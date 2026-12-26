#include "miao.h"
#include "cursor.h"
#include "web.h"
#include <objidl.h>
#include <gdiplus.h>
#include <shellapi.h>
#include <shlobj.h>
#include <algorithm>
#include <sstream>

namespace {
using namespace miao;
constexpr wchar_t MainClass[]=L"FollowMiao.Main";
constexpr wchar_t WindowTitle[]=L"跟屁喵";
constexpr UINT Tray=WM_APP+1;
constexpr UINT Quit=WM_APP+5;
constexpr int Open=1, Toggle=2, Mark=3, Reduce=4, Exit=5, Startup=6, Coat=10, Size=20, Speed=30;
constexpr int sizes[]={65,85,100,125,160}, rates[]={50,75,100,125,160};
constexpr const wchar_t *coats[]={L"芝麻",L"橘子",L"糯米",L"芋泥"};

class App {
    HWND hwnd=nullptr;
    NOTIFYICONDATAW icon{};
    bool tray=false, failed=false, missing=false, webStarted=false;
    int trayAttempts=0;
    UINT explorerRestarted=RegisterWindowMessageW(L"TaskbarCreated");
    Desktop desktop;
    CursorGuard pointer;
    Playground web;
    Settings settings;
    std::wstring directory, ini;
    void load() {
        PWSTR path=nullptr;
        if (FAILED(SHGetKnownFolderPath(FOLDERID_LocalAppData,KF_FLAG_CREATE,nullptr,&path))) return;
        directory=std::wstring(path)+L"\\FollowMiao";
        CoTaskMemFree(path);
        CreateDirectoryW(directory.c_str(),nullptr);
        ini=directory+L"\\settings.ini";
        auto get=[&](const wchar_t *key,int def) {
            return int(GetPrivateProfileIntW(L"pet",key,def,ini.c_str()));
        };
        settings.coat=get(L"coat",0);
        settings.rate=get(L"rate",100);
        settings.scale=get(L"scale",100);
        settings.prints=get(L"prints",0)!=0;
        BOOL animate=TRUE;
        SystemParametersInfoW(SPI_GETCLIENTAREAANIMATION,0,&animate,0);
        settings.reduce=get(L"reduce",!animate)!=0;
        settings.enabled=get(L"enabled",1)!=0;
        settings.dot=get(L"goldCursor",0)!=0;
        if (!settings.valid()) settings=Settings{};
    }
    void save() {
        if (ini.empty()) return;
        std::wstring section;
        auto put=[&](const wchar_t *name,int n){
            section+=name;
            section+=L"="+std::to_wstring(n);
            section.push_back(0);
        };
        put(L"coat",settings.coat);
        put(L"rate",settings.rate);
        put(L"scale",settings.scale);
        put(L"prints",settings.prints);
        put(L"reduce",settings.reduce);
        put(L"enabled",settings.enabled);
        put(L"goldCursor",settings.dot);
        WritePrivateProfileSectionW(L"pet",section.c_str(),ini.c_str());
    }
    void notify(bool add) {
        wcscpy_s(icon.szTip,settings.enabled?L"跟屁喵 · 右键打开菜单":L"跟屁喵 · 已暂停");
        if (add) tray=Shell_NotifyIconW(NIM_ADD,&icon)!=FALSE;
        else if (tray) Shell_NotifyIconW(NIM_MODIFY,&icon);
    }
    void sync() {
        int preview=!IsWindowVisible(hwnd)||IsIconic(hwnd)?0:(GetForegroundWindow()==hwnd?2:1);
        web.sync(settings,preview);
    }
    void updateCursor() {
        if (!pointer.enable(settings.dot && settings.enabled)) {
            settings.dot=false;
            PostMessageW(hwnd,WM_APP+7,0,0);
        }
    }
    void changed() {
        if (!settings.valid()) return;
        if (failed) settings.enabled=false;
        updateCursor();
        desktop.update(settings);
        notify(false);
        sync();
        SetTimer(hwnd,1,300,nullptr);
    }
    void setStartup(bool enabled) {
        const auto shortcut=StartupShortcut::currentUser(enabled);
        const bool changed=shortcut.setEnabled(enabled);
        const auto state=shortcut.state();
        web.syncStartup(state);
        if (!changed) {
            const auto message=state==StartupState::Conflict ?
                L"启动文件夹中已有同名项目，已保留原文件。请先检查此项目。" :
                L"无法更改开机自启动。请检查程序路径长度和当前账户的启动文件夹权限。";
            MessageBoxW(hwnd,message,WindowTitle,MB_ICONWARNING);
        }
    }
    void receive(const std::wstring &line) {
        if (line==L"quit") { PostMessageW(hwnd,Quit,0,0); return; }
        if (line==L"ready 1" || line==L"startupStatus 1") {
            if (line==L"ready 1") sync();
            web.syncStartup(StartupShortcut::currentUser().state());
            return;
        }
        if (line==L"startup 1" || line==L"startup 0") {setStartup(line==L"startup 1");return;}
        if (line==L"unavailable") {
            missing=true;
            InvalidateRect(hwnd,nullptr,TRUE);
            return;
        }
        std::wistringstream in(line);
        std::wstring type,extra;
        Settings next=settings;
        int a=0,b=0;
        if (!(in>>type)) return;
        if (type==L"prefs") {
            if (!(in>>next.coat>>next.scale>>next.rate>>a>>b) || (a&~1) || (b&~1)) return;
            next.prints=a!=0;
            next.reduce=b!=0;
        } else if (type==L"enable" || type==L"dot") {
            if (!(in>>a) || (a&~1)) return;
            if (type==L"enable") next.enabled=a!=0;
            else next.dot=a!=0;
        } else return;
        if (!next.valid() || (in>>extra)) return;
        settings=next;
        changed();
    }
    void show() {
        if (!webStarted) {
            webStarted=true;
            if (directory.empty()) missing=true;
            else web.open(hwnd,directory+L"\\WebView2",[this](const auto &s){receive(s);});
        }
        ShowWindow(hwnd,IsIconic(hwnd)?SW_RESTORE:SW_SHOW);
        SetForegroundWindow(hwnd);
        sync();
    }
    void menu() {
        auto m=CreatePopupMenu();
        auto item=[&](int id,const wchar_t *text,bool on=false){
            AppendMenuW(m,MF_STRING|(on?MF_CHECKED:0),id,text);
        };
        item(Open,L"打开跟屁喵");
        SetMenuDefaultItem(m,Open,FALSE);
        AppendMenuW(m,MF_SEPARATOR,0,nullptr);
        item(Toggle,L"桌面跟随",settings.enabled);
        item(Mark,L"桌面金点指针",settings.dot);
        const auto startup=StartupShortcut::currentUser().state();
        item(Startup,startup==StartupState::Moved ? L"开机自启动（其他位置）" : L"开机自启动",registered(startup));
        web.syncStartup(startup);
        auto colors=CreatePopupMenu();
        for (int n=0;n<4;++n) AppendMenuW(colors,MF_STRING|(settings.coat==n?MF_CHECKED:0),Coat+n,coats[n]);
        AppendMenuW(m,MF_POPUP,reinterpret_cast<UINT_PTR>(colors),L"选择小猫");
        auto list=[&](int start,const wchar_t *label,const int (&values)[5],int current){
            auto sub=CreatePopupMenu();
            for (int i=0;i<5;++i) AppendMenuW(sub,MF_STRING|(current==values[i]?MF_CHECKED:0),start+i,
                                               (std::to_wstring(values[i])+L"%").c_str());
            AppendMenuW(m,MF_POPUP,reinterpret_cast<UINT_PTR>(sub),label);
        };
        list(Size,L"小猫大小",sizes,settings.scale);
        list(Speed,L"跟随速度",rates,settings.rate);
        item(Reduce,L"减少动态效果",settings.reduce);
        if (failed) EnableMenuItem(m,Toggle,MF_GRAYED);
        if (!settings.enabled) EnableMenuItem(m,Mark,MF_GRAYED);
        AppendMenuW(m,MF_SEPARATOR,0,nullptr);
        item(Exit,L"退出跟屁喵");
        POINT pos{};
        GetCursorPos(&pos);
        SetForegroundWindow(hwnd);
        int cmd=TrackPopupMenu(m,TPM_RETURNCMD|TPM_RIGHTBUTTON|TPM_NONOTIFY,pos.x,pos.y,0,hwnd,nullptr);
        DestroyMenu(m);
        PostMessageW(hwnd,WM_NULL,0,0);
        if (!cmd) return;
        if (cmd==Exit) { DestroyWindow(hwnd); return; }
        if (cmd==Open) { show(); return; }
        if (cmd==Startup) {setStartup(!registered(startup));return;}
        if (cmd==Toggle) settings.enabled=!settings.enabled;
        if (cmd==Mark) settings.dot=!settings.dot;
        if (cmd==Reduce) settings.reduce=!settings.reduce;
        if (cmd>=Coat && cmd<Coat+4) settings.coat=cmd-Coat;
        if (cmd>=Size && cmd<Size+5) settings.scale=sizes[cmd-Size];
        if (cmd>=Speed && cmd<Speed+5) settings.rate=rates[cmd-Speed];
        changed();
    }
    LRESULT handle(UINT msg, WPARAM wp, LPARAM lp) {
        if (msg==explorerRestarted && icon.hWnd) { notify(true); if (!tray) show(); return 0; }
        switch (msg) {
        case Tray:
            if (lp==WM_RBUTTONUP || lp==WM_CONTEXTMENU) menu();
            else if (lp==WM_LBUTTONUP || lp==NIN_SELECT || lp==NIN_KEYSELECT) show();
            return 0;
        case ShowMain: show(); return 0;
        case Quit: DestroyWindow(hwnd); return 0;
        case WebError:
            web.close();
            missing=true;
            InvalidateRect(hwnd,nullptr,TRUE);
            return 0;
        case WM_TIMER:
            if (wp==1) { KillTimer(hwnd,1); save(); }
            if (wp==2) {
                if (!tray) notify(true);
                if (tray || ++trayAttempts>=15) {
                    KillTimer(hwnd,2);
                    if (!tray) show();
                }
            }
            return 0;
        case WM_GETMINMAXINFO: {
            auto m=reinterpret_cast<MINMAXINFO*>(lp);
            int dpi=int(GetDpiForWindow(hwnd));
            m->ptMinTrackSize={MulDiv(660,dpi,96),MulDiv(480,dpi,96)};
            return 0;
        }
        case WM_DPICHANGED: {
            auto r=reinterpret_cast<RECT*>(lp);
            SetWindowPos(hwnd,nullptr,r->left,r->top,r->right-r->left,r->bottom-r->top,SWP_NOACTIVATE|SWP_NOZORDER);
            return 0;
        }
        case WM_SIZE: web.resize(); sync(); return 0;
        case WM_ACTIVATE:
            if (LOWORD(wp)!=WA_INACTIVE && webStarted) web.syncStartup(StartupShortcut::currentUser().state());
            [[fallthrough]];
        case WM_SHOWWINDOW: PostMessageW(hwnd,WM_APP+4,0,0); break;
        case WM_APP+4: sync(); return 0;
        case WM_APP+7:
            MessageBoxW(hwnd,L"无法切换金点指针，已关闭此选项。若指针未还原，请在 Windows 鼠标属性中重新应用你的指针方案。",WindowTitle,MB_ICONWARNING);
            return 0;
        case WorkerError:
            failed=true;
            settings.enabled=false;
            updateCursor();
            sync();
            notify(false);
            MessageBoxW(hwnd,L"桌面绘制启动失败。请重新打开跟屁喵，或在项目页面反馈。",WindowTitle,MB_ICONWARNING);
            return 0;
        case WM_PAINT: {
            PAINTSTRUCT ps;
            auto dc=BeginPaint(hwnd,&ps);
            RECT rc{};
            GetClientRect(hwnd,&rc);
            SetBkMode(dc,TRANSPARENT);
            SetTextColor(dc,RGB(48,48,48));
            auto old=SelectObject(dc,GetStockObject(DEFAULT_GUI_FONT));
            DrawTextW(dc,missing?L"互动区需要 Microsoft Edge WebView2。请通过托盘图标控制桌面小猫。":L"跟屁喵  ·  正在打开互动区…",
                      -1,&rc,DT_CENTER|DT_VCENTER|DT_SINGLELINE);
            SelectObject(dc,old);
            EndPaint(hwnd,&ps);
            return 0;
        }
        case WM_CLOSE:
            if (tray) { ShowWindow(hwnd,SW_HIDE); sync(); }
            else DestroyWindow(hwnd);
            return 0;
        case WM_ENDSESSION:
            if (wp) { pointer.enable(false); save(); Shell_NotifyIconW(NIM_DELETE,&icon); }
            return 0;
        case WM_DESTROY:
            pointer.enable(false);
            web.close();
            desktop.stop();
            save();
            if (tray) Shell_NotifyIconW(NIM_DELETE,&icon);
            PostQuitMessage(0);
            return 0;
        }
        return DefWindowProcW(hwnd,msg,wp,lp);
    }
    static LRESULT CALLBACK proc(HWND wnd, UINT m, WPARAM w, LPARAM l) {
        App *self=reinterpret_cast<App*>(GetWindowLongPtrW(wnd,GWLP_USERDATA));
        if (m==WM_NCCREATE) {
            self=static_cast<App*>(reinterpret_cast<CREATESTRUCTW*>(l)->lpCreateParams);
            self->hwnd=wnd;
            SetWindowLongPtrW(wnd,GWLP_USERDATA,reinterpret_cast<LONG_PTR>(self));
        }
        return self?self->handle(m,w,l):DefWindowProcW(wnd,m,w,l);
    }
public:
    int run(HINSTANCE instance,bool background) {
        load();
        WNDCLASSW cls{};
        cls.hInstance=instance;
        cls.lpfnWndProc=proc;
        cls.lpszClassName=MainClass;
        cls.hbrBackground=GetSysColorBrush(COLOR_WINDOW);
        cls.hCursor=LoadCursorW(nullptr,IDC_ARROW);
        cls.hIcon=LoadIconW(instance,MAKEINTRESOURCEW(1));
        if (!RegisterClassW(&cls)) return 1;
        RECT rc{};
        SystemParametersInfoW(SPI_GETWORKAREA,0,&rc,0);
        const auto dpi=GetDpiForSystem();
        int w=std::min<int>(rc.right-rc.left-24,MulDiv(1120,dpi,96));
        int h=std::min<int>(rc.bottom-rc.top-24,MulDiv(770,dpi,96));
        auto window=CreateWindowExW(0,MainClass,WindowTitle,WS_OVERLAPPEDWINDOW|WS_CLIPCHILDREN,
            (rc.left+rc.right-w)/2,(rc.top+rc.bottom-h)/2,w,h,nullptr,nullptr,instance,this);
        if (!window) return 1;
        icon.cbSize=sizeof(icon);
        icon.hWnd=hwnd;
        icon.uID=1;
        icon.uFlags=NIF_MESSAGE|NIF_ICON|NIF_TIP;
        icon.uCallbackMessage=Tray;
        icon.hIcon=cls.hIcon;
        notify(true);
        updateCursor();
        desktop.start(hwnd,settings);
        // Explorer may still be starting. Keep the login launch in the
        // background and defer WebView2 until the user opens the window.
        if (!background) show();
        else if (!tray && !SetTimer(hwnd,2,1000,nullptr)) show();
        MSG msg{};
        while (GetMessageW(&msg,nullptr,0,0)>0) {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        return 0;
    }
};
} // namespace

int WINAPI wWinMain(HINSTANCE instance,HINSTANCE,PWSTR args,int) {
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    if (int result=cursorHelper(); result>=0) return result;
    const bool background=wcscmp(args,L"--tray")==0;
    HANDLE single=CreateMutexW(nullptr,FALSE,L"Local\\FollowMiao.SingleInstance");
    if (single && GetLastError()==ERROR_ALREADY_EXISTS) {
        if (!background) {
            if (HWND existing=FindWindowW(MainClass,nullptr)) PostMessageW(existing,ShowMain,0,0);
        }
        CloseHandle(single);
        return 0;
    }
    if (FAILED(CoInitializeEx(nullptr,COINIT_APARTMENTTHREADED))) return 1;
    Gdiplus::GdiplusStartupInput startup;
    ULONG_PTR token{};
    if (Gdiplus::GdiplusStartup(&token,&startup,nullptr)!=Gdiplus::Ok) return 1;
    int result=1;
    try { result=App{}.run(instance,background); }
    catch (...) { MessageBoxW(nullptr,L"跟屁喵无法启动。",WindowTitle,MB_ICONERROR); }
    Gdiplus::GdiplusShutdown(token);
    CoUninitialize();
    if (single) CloseHandle(single);
    return result;
}
