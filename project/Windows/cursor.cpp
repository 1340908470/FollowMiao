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

namespace miao {
namespace {
constexpr DWORD roles[]={OCR_NORMAL,OCR_HAND,OCR_IBEAM,OCR_CROSS,
                         OCR_SIZEWE,OCR_SIZENS,OCR_SIZENWSE,OCR_SIZENESW,OCR_SIZEALL,OCR_NO};
HCURSOR current(DWORD role) { return LoadCursorW(nullptr,MAKEINTRESOURCEW(role)); }

CursorImage pixels(HCURSOR cursor) {
    ICONINFO info{};
    if (!cursor || !GetIconInfo(cursor,&info)) return {};
    CursorImage result{info.xHotspot,info.yHotspot};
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
    return result;
}

HCURSOR drawCursor(DWORD role) {
    using namespace Gdiplus;
    const int size=std::clamp(GetSystemMetrics(SM_CXCURSOR),24,256);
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

struct Change {
    DWORD role=0;
    HCURSOR original=nullptr;
    CursorImage before,installed;
    bool changed=false;
    ~Change(){ if (original) DestroyCursor(original); }
    bool prepare(DWORD id) {
        role=id;
        auto handle=current(role);
        before=pixels(handle);
        if (before.empty()) return false;
        original=CopyCursor(handle);
        return original && pixels(original)==before;
    }
    bool apply() {
        if (pixels(current(role))!=before) return false;
        auto cursor=drawCursor(role);
        if (!cursor) return false;
        installed=pixels(cursor);
        if (installed.empty()) { DestroyCursor(cursor);return false; }
        if (!SetSystemCursor(cursor,role)) return false;
        changed=true;
        auto actual=pixels(current(role));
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
            auto now=pixels(current(role));
            if (now.empty()) continue;
            if (now!=installed) return true; // User or another app picked a new theme.
            HCURSOR copy=CopyCursor(original);
            if (copy && SetSystemCursor(copy,role) && pixels(current(role))==before) return true;
        }
        return false;
    }
};

int serve(HANDLE owner,HANDLE ready,HANDLE stop) {
    HANDLE events[]{owner,stop};
    if (WaitForMultipleObjects(2,events,FALSE,0)!=WAIT_TIMEOUT) return 1;
    std::array<Change,std::size(roles)> changes;
    for (size_t i=0;i<changes.size();++i) if (!changes[i].prepare(roles[i])) return 1;
    bool ok=true;
    for (auto &item:changes) {
        if (WaitForMultipleObjects(2,events,FALSE,0)!=WAIT_TIMEOUT || !item.apply()) {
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

std::vector<CursorImage> cursorSnapshot() {
    std::vector<CursorImage> result;
    for (auto role:roles) result.push_back(pixels(current(role)));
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
