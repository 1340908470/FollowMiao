// Temporary system cursors. Only a separate, short-lived recovery process
// owns replacements. No theme files or registry settings are edited.
#define OEMRESOURCE
#include "cursor.h"
#include <objidl.h>
#include <gdiplus.h>
#include <shellapi.h>
#include <algorithm>
#include <array>
#include <memory>
#include <utility>

namespace miao {
namespace {
// WinUser.h only defines OCR constants for a subset of the stock cursors.
// The additional identifiers are listed in Microsoft's "About Cursors".
constexpr DWORD Help=32651, PenTip=32631, Pin=32671, Person=32672, Disc=32663;
// Windows exposes 32652..32662 for loading auto-scroll graphics, but
// rejects SetSystemCursor for those IDs. Leave their directions untouched.
struct Role { DWORD id; const wchar_t *schemeKey=nullptr; };
constexpr Role roles[]={
    {OCR_NORMAL,L"Arrow"},{OCR_HAND,L"Hand"},{OCR_IBEAM,L"IBeam"},{OCR_CROSS,L"Crosshair"},
    {OCR_SIZEWE,L"SizeWE"},{OCR_SIZENS,L"SizeNS"},{OCR_SIZENWSE,L"SizeNWSE"},{OCR_SIZENESW,L"SizeNESW"},
    {OCR_SIZEALL,L"SizeAll"},{OCR_NO,L"No"},{OCR_APPSTARTING,L"AppStarting"},{OCR_WAIT,L"Wait"},
    {OCR_UP,L"UpArrow"},{Help,L"Help"},{PenTip,L"NWPen"},{Pin,L"Pin"},{Person,L"Person"},
    {Disc}
};
HCURSOR current(DWORD role) { return LoadCursorW(nullptr,MAKEINTRESOURCEW(role)); }

// GetIconInfo returns just the first image of an animated cursor. Compare the
// displayed frames too, including when checking for a user-selected new theme.
bool captureFrames(HCURSOR cursor, CursorImage &result) {
    constexpr int size=32, count=24;
    BITMAPINFO bi{};
    bi.bmiHeader={sizeof(BITMAPINFOHEADER),size,-size,1,32,BI_RGB};
    auto dc=CreateCompatibleDC(nullptr);
    if (!dc) return false;
    void *raw=nullptr;
    auto dib=CreateDIBSection(dc,&bi,DIB_RGB_COLORS,&raw,nullptr,0);
    if (!dib) {DeleteDC(dc);return false;}
    auto previous=SelectObject(dc,dib);
    auto pixels=static_cast<DWORD*>(raw);
    bool animated=false;
    for (int step=0;step<count;++step) {
        std::fill_n(pixels,size*size,0u);
        if (!DrawIconEx(dc,0,0,cursor,size,size,step,nullptr,DI_NORMAL)) break;
        GdiFlush();
        if (step && !std::equal(pixels,pixels+size*size,result.frames.front().begin())) animated=true;
        result.frames.emplace_back(pixels,pixels+size*size);
    }
    SelectObject(dc,previous);
    DeleteObject(dib);
    DeleteDC(dc);
    if (result.frames.empty()) return false;
    if (!animated) result.frames.clear();
    return true;
}

CursorImage pixels(HCURSOR cursor) {
    ICONINFO info{};
    if (!cursor || !GetIconInfo(cursor,&info)) return {};
    CursorImage image;
    auto &result=image.bitmap;
    result={info.xHotspot,info.yHotspot};
    HDC dc=CreateCompatibleDC(nullptr);
    for (auto bitmap:{info.hbmColor,info.hbmMask}) {
        if (!bitmap) {result.push_back(0); continue;}
        BITMAP bm{};
        if (!dc || !GetObjectW(bitmap,sizeof(bm),&bm) || bm.bmWidth<=0 || bm.bmWidth>1024 ||
            bm.bmHeight<=0 || bm.bmHeight>2048) { result.clear(); break; }
        BITMAPINFO bi{};
        auto &h=bi.bmiHeader;
        h.biSize=sizeof(h);
        h.biWidth=bm.bmWidth;
        h.biHeight=-bm.bmHeight;
        h.biPlanes=1;
        h.biBitCount=32;
        result.push_back(bm.bmWidth);
        result.push_back(bm.bmHeight);
        size_t start=result.size();
        result.resize(start+size_t(bm.bmWidth)*bm.bmHeight);
        if (GetDIBits(dc,bitmap,0,bm.bmHeight,result.data()+start,&bi,DIB_RGB_COLORS)!=bm.bmHeight) {
            result.clear();
            break;
        }
    }
    if (dc) DeleteDC(dc);
    if (info.hbmMask) DeleteObject(info.hbmMask);
    if (info.hbmColor) DeleteObject(info.hbmColor);
    if (!image.empty() && !captureFrames(cursor,image)) return {};
    return image;
}

HCURSOR drawCursor(DWORD role, int size) {
    using namespace Gdiplus;
    if (role==OCR_APPSTARTING || role==OCR_WAIT) {
        const int id=role==OCR_APPSTARTING ? 201 : 202;
        return static_cast<HCURSOR>(LoadImageW(GetModuleHandleW(nullptr),MAKEINTRESOURCEW(id),
                                               IMAGE_CURSOR,size,size,LR_DEFAULTCOLOR));
    }
    const int center=size/2;
    Bitmap image(size,size,PixelFormat32bppPARGB);
    {
        Graphics g(&image);
        g.Clear(Color(0u));
        g.SetSmoothingMode(SmoothingModeAntiAlias);
        g.TranslateTransform(float(center),float(center));
        g.ScaleTransform(size/32.f,size/32.f);
        auto disc=[&](ARGB c,REAL r){
            SolidBrush brush(c);
            g.FillEllipse(&brush,-r,-r,2*r,2*r);
        };
        constexpr ARGB paper=0xfffcfcfa, ink=0xff101012, gold=0xffffc116;
        auto spot=[&](REAL r){disc(paper,r+2.1f);disc(ink,r+1.1f);disc(gold,r);};
        auto line=[&](ARGB c,REAL width,REAL x,REAL y,REAL a,REAL b) {
            Pen p(c,width);
            p.SetLineCap(LineCapRound,LineCapRound,DashCapRound);
            g.DrawLine(&p,x,y,a,b);
        };
        if (role==OCR_NORMAL) spot(3.8f);
        else if (role==OCR_HAND) { spot(5); disc(ink,2.15f); disc(gold,.95f); }
        else if (role==OCR_NO) { spot(5.55f); line(ink,1.8f,-4,-4,4,4); }
        else if (role==Help || role==Pin || role==Person || role==PenTip || role==Disc) {
            // Short, role-specific marks next to the same fixed hotspot.
            for (ARGB c:{paper,ink}) {
                Pen pen(c,c==paper?3.8f:1.85f);
                pen.SetLineCap(LineCapRound,LineCapRound,DashCapRound);
                pen.SetLineJoin(LineJoinRound);
                if (role==Help) {
                    g.DrawBezier(&pen,5.f,-10.f,6.f,-15.f,14.f,-13.f,11.f,-9.f);
                    g.DrawLine(&pen,11.f,-9.f,8.f,-6.5f);
                    g.DrawLine(&pen,8.f,-6.5f,8.f,-5.7f);
                    g.DrawLine(&pen,8.f,-2.5f,8.f,-2.3f);
                } else if (role==Person) {
                    g.DrawEllipse(&pen,6.f,-12.5f,5.f,5.f);
                    g.DrawArc(&pen,4.f,-5.f,9.f,8.f,180.f,180.f);
                } else if (role==Pin) {
                    g.DrawArc(&pen,-5.f,-13.f,10.f,10.f,143.f,254.f);
                    g.DrawLine(&pen,-4.f,-5.f,0.f,0.f);
                    g.DrawLine(&pen,4.f,-5.f,0.f,0.f);
                    g.DrawEllipse(&pen,-1.f,-9.f,2.f,2.f);
                } else if (role==PenTip) {
                    PointF shape[]={{1,-1},{3,-6},{10,-13},{13,-10},{6,-3},{1,-1}};
                    g.DrawLines(&pen,shape,int(std::size(shape)));
                    g.DrawLine(&pen,8.f,-11.f,11.f,-8.f);
                } else {
                    g.DrawEllipse(&pen,3.f,-13.f,10.f,10.f);
                    g.DrawEllipse(&pen,7.f,-9.f,2.f,2.f);
                }
            }
            spot(role==Pin||role==PenTip?2.1f:3.25f);
        }
        else {
            if (role==OCR_SIZENS) g.RotateTransform(90);
            if (role==OCR_SIZENWSE) g.RotateTransform(45);
            if (role==OCR_SIZENESW) g.RotateTransform(-45);
            for (ARGB c:{paper,ink}) {
                float width=c==paper?3.6f:1.65f;
                auto stroke=[&](float x,float y,float a,float b){line(c,width,x,y,a,b);};
                if (role==OCR_IBEAM) {
                    stroke(0,-8,0,8);
                    for (float d:{-1.f,1.f}) {
                        stroke(-3.4f,9*d,0,8.2f*d);
                        stroke(0,8.2f*d,3.4f,9*d);
                    }
                } else if (role==OCR_CROSS) {
                    stroke(-10,0,10,0); stroke(0,-10,0,10);
                } else if (role==OCR_UP) {
                    stroke(0,-3,0,-11);
                    stroke(-3.2f,-7.5f,0,-11);
                    stroke(3.2f,-7.5f,0,-11);
                } else {
                    int count=role==OCR_SIZEALL?4:2;
                    for (int i=0;i<count;++i) {
                        stroke(0,0,10,0);stroke(6,-3.3f,10,0);stroke(6,3.3f,10,0);
                        g.RotateTransform(360.f/count);
                    }
                }
            }
            if (role==OCR_IBEAM) { disc(ink,2.28f);disc(gold,1.54f); }
            else spot(2.15f);
        }
    }
    ICONINFO info{};
    info.xHotspot=info.yHotspot=center;
    if (image.GetHBITMAP(Color(0u),&info.hbmColor)!=Ok) return nullptr;
    std::vector<BYTE> blank(((size+15)/16)*2*size,0);
    info.hbmMask=CreateBitmap(size,size,1,1,blank.data());
    HCURSOR cur=info.hbmMask?CreateIconIndirect(&info):nullptr;
    DeleteObject(info.hbmColor);
    if (info.hbmMask) DeleteObject(info.hbmMask);
    return cur;
}

// CopyCursor and even CopyImage of a *system* animation can return a still
// frame. Load the matching ANI at the active size before touching the role.
// Never reload the entire user scheme or overwrite another app's changes.
HCURSOR backup(const Role &role, HCURSOR handle, const CursorImage &before) {
    if (!before.frames.empty() && role.schemeKey) {
        std::wstring file(32768,L'\0');
        DWORD bytes=DWORD(file.size()*sizeof(wchar_t));
        auto status=RegGetValueW(HKEY_CURRENT_USER,L"Control Panel\\Cursors",role.schemeKey,
                                 RRF_RT_REG_SZ|RRF_RT_REG_EXPAND_SZ,nullptr,file.data(),&bytes);
        file.resize(status==ERROR_SUCCESS ? wcslen(file.c_str()) : 0);
        // The built-in scheme can have empty values. Use a stock file only
        // when the hotspot, bitmap and sampled animation all match.
        if (file.empty() && (role.id==OCR_APPSTARTING || role.id==OCR_WAIT)) {
            wchar_t dir[MAX_PATH]{};
            auto len=GetWindowsDirectoryW(dir,MAX_PATH);
            if (len && len<MAX_PATH)
                file=std::wstring(dir)+(role.id==OCR_WAIT ? L"\\Cursors\\aero_busy.ani" : L"\\Cursors\\aero_working.ani");
        }
        if (file.size()>7 && file[1]==L':' && file[2]==L'\\' &&
            _wcsicmp(file.c_str()+file.size()-4,L".ani")==0 &&
            GetDriveTypeW(file.substr(0,3).c_str())==DRIVE_FIXED) {
            auto width=int(before.bitmap[2] ? before.bitmap[2] : before.bitmap[3]);
            auto saved=static_cast<HCURSOR>(LoadImageW(nullptr,file.c_str(),IMAGE_CURSOR,
                                                      width,width,LR_LOADFROMFILE));
            if (saved && pixels(saved)==before) return saved;
            if (saved) DestroyCursor(saved);
        }
    }
    if (!handle) return nullptr;
    auto copy=static_cast<HCURSOR>(CopyImage(handle,IMAGE_CURSOR,0,0,0));
    if (copy && copy!=handle && pixels(copy)==before) return copy;
    if (copy && copy!=handle) DestroyCursor(copy);
    return nullptr;
}

struct Change {
    Role role{};
    HCURSOR original=nullptr;
    CursorImage before,installed;
    bool changed=false;
    ~Change(){ if (original) DestroyCursor(original); }
    bool prepare(Role spec) {
        role=spec;
        auto handle=current(role.id);
        before=pixels(handle);
        if (before.empty()) return false;
        original=backup(role,handle,before);
        return original!=nullptr;
    }
    bool apply() {
        if (!original || pixels(current(role.id))!=before) return false;
        auto cursor=drawCursor(role.id,std::clamp(GetSystemMetrics(SM_CXCURSOR),24,256));
        if (!cursor) return false;
        installed=pixels(cursor);
        if (installed.empty()) { DestroyCursor(cursor);return false; }
        if (installed==before) { DestroyCursor(cursor);return true; }
        if (!SetSystemCursor(cursor,role.id)) return false;
        changed=true;
        auto actual=pixels(current(role.id));
        if (actual.empty()) return false;
        if (actual!=installed) {
            // A driver may normalize the bitmap. Never leave an unverified
            // replacement behind if it does not round-trip.
            installed=std::move(actual);
            return false;
        }
        return true;
    }
    bool restore() {
        if (!changed) return true;
        for (int n=0;n<3;++n) {
            auto now=pixels(current(role.id));
            if (now.empty()) continue;
            if (now!=installed) {changed=false;return true;}
            // SetSystemCursor consumes its input. Pass the real private
            // handle, never a flattened copy of a multi-frame cursor.
            auto saved=before.frames.empty() ? CopyCursor(original) : std::exchange(original,nullptr);
            if (!saved) continue;
            if (SetSystemCursor(saved,role.id) && pixels(current(role.id))==before) {
                changed=false;
                return true;
            }
            if (!before.frames.empty()) original=backup(role,nullptr,before);
        }
        return false;
    }
};

int serve(HANDLE owner,HANDLE ready,HANDLE stop) {
    HANDLE events[]{owner,stop};
    if (WaitForMultipleObjects(2,events,FALSE,0)!=WAIT_TIMEOUT) return 1;
    std::array<Change,std::size(roles)> changes;
    for (size_t i=0;i<changes.size();++i) {
        if (!changes[i].prepare(roles[i]) && roles[i].id==OCR_NORMAL) return 1;
    }
    bool ok=true;
    for (auto &item:changes) {
        if (WaitForMultipleObjects(2,events,FALSE,0)!=WAIT_TIMEOUT) {
            ok=false;
            break;
        }
        // Extra roles depend on the OS and current theme. A missing one
        // must not disable the ordinary pointer or the other animations.
        if (!item.apply() && (!item.restore() || item.role.id==OCR_NORMAL)) {
            ok=false;
            break;
        }
    }
    if (ok && SetEvent(ready)) WaitForMultipleObjects(2,events,FALSE,INFINITE);
    bool restored=true;
    for (auto &item:changes) if (!item.restore()) restored=false;
    if (!restored) return 2;
    return ok?0:1;
}
} // namespace

CursorSet cursorSnapshot() {
    CursorSet result;
    for (auto role:roles) result.emplace(role.id,pixels(current(role.id)));
    return result;
}

CursorSet cursorPreview(int size) {
    CursorSet result;
    for(auto role:roles) {
        auto preview=drawCursor(role.id,size);
        result.emplace(role.id,pixels(preview));
        if (preview) DestroyCursor(preview);
    }
    return result;
}

int cursorHelper() {
    int count=0;
    auto args=CommandLineToArgvW(GetCommandLineW(),&count);
    if (!args) return -1;
    if (count!=5 || wcscmp(args[1],L"--cursor-guard")) {LocalFree(args);return -1;}
    auto read=[&](int i){return reinterpret_cast<HANDLE>(_wcstoui64(args[i],nullptr,10));};
    HANDLE owner=read(2),ready=read(3),stop=read(4);
    LocalFree(args);
    if (!GetProcessId(owner) || !ready || !stop) return 1;
    Gdiplus::GdiplusStartupInput startup;
    ULONG_PTR token{};
    if (Gdiplus::GdiplusStartup(&token,&startup,nullptr)!=Gdiplus::Ok) return 1;
    int status=serve(owner,ready,stop);
    Gdiplus::GdiplusShutdown(token);
    return status;
}

CursorGuard::~CursorGuard() { enable(false); }
bool CursorGuard::alive() const { return child && WaitForSingleObject(child,0)==WAIT_TIMEOUT; }

bool CursorGuard::enable(bool on) {
    if (child) {
        if (on && alive()) return true;
        SetEvent(stop);
        WaitForSingleObject(child,INFINITE);
        DWORD status=1;
        GetExitCodeProcess(child,&status);
        CloseHandle(child); CloseHandle(stop);
        child=stop=nullptr;
        if (status!=0) return false;
    }
    if (!on) return true;
    std::wstring path(32768,0);
    DWORD len=GetModuleFileNameW(nullptr,path.data(),DWORD(path.size()));
    if (!len || len>=path.size()) return false;
    path.resize(len);
    SECURITY_ATTRIBUTES sa{sizeof(sa),nullptr,TRUE};
    HANDLE owner=OpenProcess(SYNCHRONIZE|PROCESS_QUERY_LIMITED_INFORMATION,TRUE,GetCurrentProcessId());
    HANDLE ready=CreateEventW(&sa,TRUE,FALSE,nullptr);
    stop=CreateEventW(&sa,TRUE,FALSE,nullptr);
    HANDLE shared[]{owner,ready,stop};
    STARTUPINFOEXW info{};
    info.StartupInfo.cb=sizeof(info);
    SIZE_T bytes=0;
    InitializeProcThreadAttributeList(nullptr,1,0,&bytes);
    std::vector<BYTE> buffer(bytes);
    info.lpAttributeList=reinterpret_cast<LPPROC_THREAD_ATTRIBUTE_LIST>(buffer.data());
    if (owner && ready && stop && InitializeProcThreadAttributeList(info.lpAttributeList,1,0,&bytes)) {
        if (UpdateProcThreadAttribute(info.lpAttributeList,0,PROC_THREAD_ATTRIBUTE_HANDLE_LIST,
                                      shared,sizeof(shared),nullptr,nullptr)) {
            std::wstring args=L"\""+path+L"\" --cursor-guard";
            for (auto h:shared) args+=L" "+std::to_wstring(reinterpret_cast<UINT_PTR>(h));
            PROCESS_INFORMATION pi{};
            if (CreateProcessW(path.c_str(),args.data(),nullptr,nullptr,TRUE,
                               EXTENDED_STARTUPINFO_PRESENT|CREATE_NO_WINDOW,nullptr,nullptr,&info.StartupInfo,&pi)) {
                child=pi.hProcess;
                CloseHandle(pi.hThread);
            }
        }
        DeleteProcThreadAttributeList(info.lpAttributeList);
    }
    if (owner) CloseHandle(owner);
    HANDLE wait[]{ready,child};
    bool started=child && WaitForMultipleObjects(2,wait,FALSE,5000)==WAIT_OBJECT_0;
    if (ready) CloseHandle(ready);
    if (!started) {
        if (child) enable(false);
        else if (stop) { CloseHandle(stop);stop=nullptr; }
    }
    return started;
}
} // namespace miao
