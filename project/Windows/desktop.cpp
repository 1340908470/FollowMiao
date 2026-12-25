#include "miao.h"
#include <shellscalingapi.h>
#include <algorithm>
#include <array>
#include <cmath>
#include <deque>
#include <stdexcept>

namespace miao {
using Seconds = std::chrono::duration<double>;
namespace {
struct Click { int button; POINT where; };
struct Mouse {
    std::deque<Click> clicks;
    int last = 0;
    std::array<DWORD,3> fallback{};
    bool activity = false;
    static int buttons() {
        return ((GetAsyncKeyState(VK_LBUTTON)&0x8000) ? 1 : 0)
            | ((GetAsyncKeyState(VK_RBUTTON)&0x8000) ? 2 : 0)
            | ((GetAsyncKeyState(VK_MBUTTON)&0x8000) ? 4 : 0);
    }
    void clear() {
        last = buttons();
        clicks.clear();
        fallback.fill(0);
    }
    void input(HRAWINPUT handle, POINT position, DWORD timestamp) {
        RAWINPUT data{};
        UINT bytes = sizeof(data);
        if (GetRawInputData(handle,RID_INPUT,&data,&bytes,sizeof(RAWINPUTHEADER))==UINT(-1)
            || data.header.dwType!=RIM_TYPEMOUSE) return;
        const auto &mouse=data.data.mouse;
        const USHORT down[]={RI_MOUSE_LEFT_BUTTON_DOWN,RI_MOUSE_RIGHT_BUTTON_DOWN,RI_MOUSE_MIDDLE_BUTTON_DOWN};
        const USHORT up[]={RI_MOUSE_LEFT_BUTTON_UP,RI_MOUSE_RIGHT_BUTTON_UP,RI_MOUSE_MIDDLE_BUTTON_UP};
        if (mouse.lLastX || mouse.lLastY) activity=true;
        for (int i=0;i<3;++i) {
            if (mouse.usButtonFlags & down[i]) {
                // A delayed raw down may have been recovered by polling already.
                if (!(fallback[i] && LONG(timestamp-fallback[i])<=3) && clicks.size()<32)
                    clicks.push_back({i+1,position});
                fallback[i]=0;
                last |= 1<<i;
                activity=true;
            }
            if (mouse.usButtonFlags & up[i]) {
                last &= ~(1<<i);
                fallback[i]=0;
                activity=true;
            }
        }
    }
    void poll(Sample &p) {
        const int pressed=buttons(), changes=pressed & ~last;
        last=pressed;
        for (int i=0;i<3;++i) {
            if (changes & (1<<i)) {
                if (clicks.size()<32) clicks.push_back({i+1,p.mouse});
                fallback[i]=GetTickCount();
            }
        }
        p.held=(pressed&1)!=0;
        if (!clicks.empty()) {
            p.button=clicks.front().button;
            p.down=clicks.front().where;
            clicks.pop_front();
        }
        activity=false;
    }
};

LRESULT CALLBACK panelProc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
    if (msg==WM_NCHITTEST) return HTTRANSPARENT;
    if (msg==WM_MOUSEACTIVATE) return MA_NOACTIVATE;
    if (msg==WM_CLOSE) return 0;
    return DefWindowProcW(hwnd,msg,wp,lp);
}
struct Overlay {
    HWND cat = panel();
    HANDLE timer = CreateWaitableTimerExW(nullptr,nullptr,CREATE_WAITABLE_TIMER_HIGH_RESOLUTION,TIMER_ALL_ACCESS);
    bool registered = false;
    void listen(bool on) {
        if (registered==on) return;
        RAWINPUTDEVICE device{1,2,DWORD(on?RIDEV_INPUTSINK:RIDEV_REMOVE),on?cat:nullptr};
        if (RegisterRawInputDevices(&device,1,sizeof(device))) registered=on;
    }
    void hide() {
        if (IsWindowVisible(cat)) ShowWindow(cat,SW_HIDE);
    }
    ~Overlay() {
        listen(false);
        if (cat) DestroyWindow(cat);
        if (timer) CloseHandle(timer);
    }
    void wait(HANDLE wake, double seconds) {
        LARGE_INTEGER due;
        due.QuadPart = -std::max<LONGLONG>(1,LONGLONG(seconds*10000000));
        const bool armed = timer && SetWaitableTimer(timer,&due,0,nullptr,nullptr,FALSE);
        HANDLE events[]{wake,timer};
        MsgWaitForMultipleObjectsEx(armed?2:1,events,DWORD(std::ceil(seconds*1000))+1,QS_ALLINPUT,MWMO_INPUTAVAILABLE);
    }
};
} // namespace

HWND panel() {
    static const auto name=L"FollowMiao.Layer";
    static const ATOM atom=[] {
        WNDCLASSW cls{};
        cls.lpfnWndProc=panelProc;
        cls.hInstance=GetModuleHandleW(nullptr);
        cls.lpszClassName=name;
        return RegisterClassW(&cls);
    }();
    if (!atom) return nullptr;
    const DWORD flags=WS_EX_TOOLWINDOW|WS_EX_TRANSPARENT|WS_EX_NOACTIVATE|WS_EX_TOPMOST|WS_EX_LAYERED;
    return CreateWindowExW(flags,name,L"",WS_POPUP,0,0,1,1,nullptr,nullptr,GetModuleHandleW(nullptr),nullptr);
}
bool excluded(HWND owner, POINT p) {
    if (!owner || !IsWindowVisible(owner) || IsIconic(owner)) return false;
    RECT rect{};
    if (!GetWindowRect(owner,&rect) || !PtInRect(&rect,p)) return false;
    // WebView2 lives in another process. Check the top-level host, not the PID.
    return GetAncestor(WindowFromPoint(p),GA_ROOT)==owner;
}
Desktop::Desktop() : wake(CreateEventW(nullptr,FALSE,FALSE,nullptr)) {}
Desktop::~Desktop() { stop(); if (wake) CloseHandle(wake); }
void Desktop::start(HWND owner, Settings initial) {
    if (!wake) throw std::runtime_error("Cannot create desktop event");
    current=initial;
    worker=std::thread([this,owner]{
        try { run(owner); }
        catch (...) { PostMessageW(owner,WorkerError,0,0); }
    });
}
void Desktop::update(Settings settings) {
    std::lock_guard<std::mutex> lock(mutex);
    current=settings;
    SetEvent(wake);
}
void Desktop::stop() {
    if (!worker.joinable()) return;
    {
        std::lock_guard<std::mutex> lock(mutex);
        quitting=true;
    }
    SetEvent(wake);
    worker.join();
}
void Desktop::run(HWND owner) {
    Overlay overlay;
    if (!overlay.cat) throw std::runtime_error("Cannot create desktop overlay");
    Engine engine;
    Mouse input;
    Settings s;
    HMONITOR monitor=nullptr;
    MONITORINFOEXW info{};
    info.cbSize=sizeof(info);
    UINT dpi=96;
    int hz=60;
    POINT previous{};
    bool restart=true, active=false, running=false;
    double alpha=1;
    auto last=Clock::now(), moved=last, next=last, refresh=last;
    for (;;) {
        {
            std::lock_guard<std::mutex> lock(mutex);
            if (quitting) break;
            s=current;
        }
        if (s.enabled!=running) {
            running=s.enabled;
            overlay.listen(running);
            if (!running) overlay.hide();
            restart=true;
            input.clear();
            next=Clock::now();
        }
        MSG msg{};
        // Bound the amount of work in one pass, including on high-polling mice.
        for (int n=0; n<256 && PeekMessageW(&msg,nullptr,0,0,PM_REMOVE); ++n) {
            if (msg.message==WM_QUIT) return;
            if (msg.message==WM_INPUT && running)
                input.input(reinterpret_cast<HRAWINPUT>(msg.lParam),msg.pt,msg.time);
            if (msg.message==WM_DISPLAYCHANGE || msg.message==WM_DPICHANGED) monitor=nullptr;
            DispatchMessageW(&msg);
        }
        if (!running) {
            MsgWaitForMultipleObjectsEx(1,&wake,INFINITE,QS_ALLINPUT,MWMO_INPUTAVAILABLE);
            continue;
        }
        auto now=Clock::now();
        if (now<next && (active || !input.activity)) {
            overlay.wait(wake,Seconds(next-now).count());
            continue;
        }
        Sample p;
        HMONITOR screen = GetCursorPos(&p.mouse) ? MonitorFromPoint(p.mouse,MONITOR_DEFAULTTONULL) : nullptr;
        if (!screen || excluded(owner,p.mouse)) {
            overlay.hide();
            restart=true;
            input.clear();
            input.activity=false;
            next=now+std::chrono::milliseconds(25);
            active=true;
            continue;
        }
        if (screen!=monitor || now>=refresh) {
            if (!GetMonitorInfoW(screen,&info)) {
                overlay.hide();
                overlay.wait(wake,.05);
                continue;
            }
            monitor=screen;
            refresh=now+std::chrono::seconds(2);
            UINT dy=96;
            if (FAILED(GetDpiForMonitor(screen,MDT_EFFECTIVE_DPI,&dpi,&dy))) dpi=96;
            DEVMODEW mode{};
            mode.dmSize=sizeof(mode);
            hz=EnumDisplaySettingsW(info.szDevice,ENUM_CURRENT_SETTINGS,&mode)
                ? std::clamp(int(mode.dmDisplayFrequency),60,120) : 60;
        }
        p.screen=info.rcMonitor;
        p.size=56*s.scale*.01*dpi/96.;
        p.restart=restart;
        while (!input.clicks.empty() && excluded(owner,input.clicks.front().where)) input.clicks.pop_front();
        input.poll(p);
        if (restart || p.mouse.x!=previous.x || p.mouse.y!=previous.y || p.button) {
            previous=p.mouse;
            moved=now;
        }
        p.dt=restart ? 1./hz : std::clamp(Seconds(now-last).count(),.001,p.button?1./60:(active?1./30:.08));
        restart=false;
        last=now;
        const auto frame=engine.render(s,p);
        const double idle=Seconds(now-moved).count();
        const double target=frame.pose=="drag" && idle<.1 ? .78 : (idle>12.3?.70:1.);
        alpha+=(target-alpha)*(1-std::exp(-18*p.dt));
        engine.show(overlay.cat,frame.origin,BYTE(std::round(255*alpha)));
        active=frame.moving || idle<1.5;
        const int fps=active?hz:(idle<12.8?30:16);
        next=now+std::chrono::microseconds(1000000/fps);
    }
}
} // namespace miao
