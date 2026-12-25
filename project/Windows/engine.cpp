#include "miao.h"
#include <objidl.h>
#include <gdiplus.h>
#include <quickjs.h>
#include <array>
#include <cmath>
#include <stdexcept>

namespace miao {
using namespace Gdiplus;
void registerContours(JSContext *ctx, JSValueConst global);
std::string resource(int id) {
    auto exe = GetModuleHandleW(nullptr);
    auto info = FindResourceW(exe, MAKEINTRESOURCEW(id), RT_RCDATA);
    auto ptr = info ? LockResource(LoadResource(exe, info)) : nullptr;
    if (!ptr) throw std::runtime_error("Missing embedded resource");
    return {static_cast<const char*>(ptr), SizeofResource(exe, info)};
}
std::wstring wide(const std::string &s) {
    int n = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, s.c_str(), -1, nullptr, 0);
    if (!n) throw std::runtime_error("Invalid UTF-8");
    std::wstring result(n, 0);
    MultiByteToWideChar(CP_UTF8, 0, s.c_str(), -1, result.data(), n);
    result.resize(n-1);
    return result;
}

// Win32 layered windows need top-down, premultiplied BGRA. The DIB, GDI+
// bitmap and screen DC all refer to the same memory, even at non-integer DPI.
class Surface {
    HDC dc = nullptr;
    HBITMAP dib = nullptr;
    HGDIOBJ original = nullptr;
    std::unique_ptr<Bitmap> bitmap;
    void release() {
        graphics.reset();
        bitmap.reset();
        if (original) SelectObject(dc, original);
        if (dib) DeleteObject(dib);
        if (dc) DeleteDC(dc);
        dc = nullptr;
        dib = nullptr;
        original = nullptr;
        size = 0;
    }
public:
    BYTE *pixels = nullptr;
    int size = 0;
    std::unique_ptr<Graphics> graphics;
    ~Surface() { release(); }
    void resize(int side) {
        if (size == side) return;
        release();
        BITMAPINFO info{};
        auto &h = info.bmiHeader;
        h.biSize = sizeof(h);
        h.biWidth = side;
        h.biHeight = -side;
        h.biPlanes = 1;
        h.biBitCount = 32;
        h.biCompression = BI_RGB;
        dc = CreateCompatibleDC(nullptr);
        dib = CreateDIBSection(dc, &info, DIB_RGB_COLORS, reinterpret_cast<void**>(&pixels), nullptr, 0);
        if (!dc || !dib) throw std::runtime_error("Cannot allocate the desktop surface");
        original = SelectObject(dc, dib);
        size = side;
        bitmap.reset(new Bitmap(side, side, side * 4, PixelFormat32bppPARGB, pixels));
        graphics.reset(Graphics::FromImage(bitmap.get()));
        if (graphics->GetLastStatus() != Ok) throw std::runtime_error("GDI+ graphics unavailable");
        graphics->SetSmoothingMode(SmoothingModeAntiAlias);
        graphics->SetPixelOffsetMode(PixelOffsetModeHalf);
    }
    void display(HWND hwnd, POINT at, BYTE opacity) {
        POINT zero{};
        SIZE extent{size, size};
        BLENDFUNCTION blend{AC_SRC_OVER, 0, opacity, AC_SRC_ALPHA};
        if (!UpdateLayeredWindow(hwnd, nullptr, &at, &extent, dc, &zero, 0, &blend, ULW_ALPHA)) return;
        if (!IsWindowVisible(hwnd)) {
            SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
        }
    }
};

struct Engine::Impl {
    Surface cat;
    GraphicsPath path{FillModeWinding};
    PointF cursor{}, first{};
    std::array<GraphicsState, 64> states{};
    int depth = 0;
    JSRuntime *runtime = nullptr;
    JSContext *ctx = nullptr;
    JSValue render = JS_UNDEFINED;

    ~Impl() {
        if (ctx) {
            JS_FreeValue(ctx, render);
            JS_FreeContext(ctx);
        }
        if (runtime) JS_FreeRuntime(runtime);
    }
    std::string str(JSValueConst v) {
        const char *p = JS_ToCString(ctx, v);
        std::string s = p ? p : "JavaScript error";
        if (p) JS_FreeCString(ctx, p);
        return s;
    }
    void check(JSValueConst v) {
        if (!JS_IsException(v)) return;
        auto ex = JS_GetException(ctx);
        auto message = str(ex);
        JS_FreeValue(ctx, ex);
        throw std::runtime_error(message);
    }
    void init(bool accelerate) {
        runtime = JS_NewRuntime();
        if (!runtime) throw std::bad_alloc();
        JS_SetMemoryLimit(runtime, 64 * 1024 * 1024);
        JS_SetMaxStackSize(runtime, 1024 * 1024);
        ctx = JS_NewContext(runtime);
        if (!ctx) throw std::bad_alloc();
        JS_SetContextOpaque(ctx, this);
        auto global = JS_GetGlobalObject(ctx);
        JS_SetPropertyStr(ctx, global, "drawOp", JS_NewCFunction(ctx, draw, "drawOp", 1));
        if (accelerate) registerContours(ctx,global);
        JS_FreeValue(ctx, global);
        const auto script = resource(101);
        auto result = JS_Eval(ctx, script.c_str(), script.size(), "desktop.js", JS_EVAL_TYPE_GLOBAL);
        check(result);
        JS_FreeValue(ctx, result);
        global = JS_GetGlobalObject(ctx);
        render = JS_GetPropertyStr(ctx, global, "renderFrame");
        JS_FreeValue(ctx, global);
        check(render);
        if (!JS_IsFunction(ctx, render)) throw std::runtime_error("Missing renderer");
    }

    static JSValue draw(JSContext *c, JSValueConst, int count, JSValueConst *args) {
        auto &self = *static_cast<Impl*>(JS_GetContextOpaque(c));
        auto &g = *self.cat.graphics;
        auto &path = self.path;
        auto &point = self.cursor;
        int op;
        if (count < 1 || count > 7 || JS_ToInt32(c, &op, args[0])) return JS_EXCEPTION;
        double v[6]{};
        for (int i = 1; i < count; ++i)
            if (JS_ToFloat64(c, &v[i-1], args[i])) return JS_EXCEPTION;
        auto f = [&](int i) { return static_cast<REAL>(v[i]); };
        const REAL x = f(0), y = f(1);
        constexpr REAL degrees = 57.29577951f;
        switch (op) {
        case 0: path.Reset(); path.SetFillMode(FillModeWinding); break;
        case 1: path.StartFigure(); self.first = point = {x,y}; break;
        case 2: path.AddLine(point, {x,y}); point = {x,y}; break;
        case 3: {
            // Convert the quadratic to its exact cubic equivalent.
            PointF end{f(2),f(3)};
            PointF p{(point.X+2*x)/3,(point.Y+2*y)/3}, q{(end.X+2*x)/3,(end.Y+2*y)/3};
            path.AddBezier(point,p,q,end);
            point=end;
            break;
        }
        case 4: path.AddBezier(point, {x,y}, {f(2),f(3)}, {f(4),f(5)}); point={f(4),f(5)}; break;
        case 5: path.CloseFigure(); point=self.first; break;
        case 6: {
            const REAL a=f(2), b=f(3);
            path.AddEllipse(x-a,y-b,2*a,2*b);
            if (f(4)) {
                Matrix m;
                m.RotateAt(f(4)*degrees, {x,y});
                path.Transform(&m);
            }
            break;
        }
        case 7: {
            SolidBrush brush(Color(static_cast<ARGB>(v[0])));
            g.FillPath(&brush, &path);
            break;
        }
        case 8: {
            Pen pen(Color(static_cast<ARGB>(v[0])), y);
            pen.SetLineJoin(LineJoinRound);
            pen.SetLineCap(LineCapRound, LineCapRound, DashCapRound);
            g.DrawPath(&pen, &path);
            break;
        }
        case 9:
            if (self.depth >= int(self.states.size())) return JS_ThrowRangeError(c, "Canvas stack overflow");
            self.states[self.depth++]=g.Save(); break;
        case 10:
            if (!self.depth) return JS_ThrowRangeError(c, "Canvas stack underflow");
            g.Restore(self.states[--self.depth]); break;
        case 11: g.TranslateTransform(x,y); break;
        case 12: g.ScaleTransform(x,y); break;
        case 13: g.RotateTransform(x*degrees); break;
        case 14: g.SetClip(&path, CombineModeIntersect); break;
        default: return JS_ThrowTypeError(c,"Unknown drawing command");
        }
        return JS_UNDEFINED;
    }
};

Engine::Engine(bool accelerate) : impl(std::make_unique<Impl>()) { impl->init(accelerate); }
Engine::~Engine() = default;
Frame Engine::render(const Settings &s, const Sample &p) {
    auto &a = *impl;
    const int half = int(std::ceil(p.size * .83 + 5));
    a.cat.resize(half*2);
    a.cat.graphics->Clear(Color(0u));
    auto num = [&](double d){ return JS_NewFloat64(a.ctx,d); };
    JSValue values[] = {num(p.dt), num(p.mouse.x), num(p.mouse.y), num(p.screen.left), num(p.screen.top),
        num(p.screen.right), num(p.screen.bottom), num(p.button), num(p.down.x), num(p.down.y), num(p.size),
        num(s.rate*.01), num(s.reduce), num(s.coat), num(p.held), num(p.restart), num(half)};
    auto result = JS_Call(a.ctx,a.render,JS_UNDEFINED,int(std::size(values)),values);
    a.check(result);
    Frame frame;
    auto property = [&](int n) { return JS_GetPropertyUint32(a.ctx,result,n); };
    auto left=property(0), top=property(1), pose=property(2), active=property(3), contact=property(4);
    int x=0, y=0;
    JS_ToInt32(a.ctx,&x,left);
    JS_ToInt32(a.ctx,&y,top);
    frame.origin={x,y};
    frame.pose=a.str(pose);
    frame.moving=JS_ToBool(a.ctx,active)>0;
    frame.contact=JS_ToBool(a.ctx,contact)>0;
    for (auto value : {left,top,pose,active,contact,result}) JS_FreeValue(a.ctx,value);
    if (a.depth) throw std::runtime_error("Unbalanced drawing state");
    a.cat.graphics->Flush(FlushIntentionSync);
    return frame;
}

BYTE Engine::alpha(int x, int y) const {
    auto &b=impl->cat;
    if (x<0 || y<0 || x>=b.size || y>=b.size) return 0;
    return b.pixels[(y*b.size+x)*4+3];
}
std::vector<BYTE> Engine::pixels() const {
    auto &b=impl->cat;
    return {b.pixels,b.pixels+b.size*b.size*4};
}
void Engine::show(HWND window, POINT at, BYTE opacity) { impl->cat.display(window,at,opacity); }
} // namespace miao
