#include "miao.h"
#include "web.h"
#include "cursor.h"
#include <objidl.h>
#include <gdiplus.h>
#include <algorithm>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <set>
#include <stdexcept>
#include <vector>

using namespace miao;
static void require(bool ok, const char *reason) {
    if (!ok) throw std::runtime_error(reason);
}
static void comparePixels(Engine &fast) {
    Engine reference(false);
    Settings s;
    Sample p;
    p.screen={0,0,1600,900};
    p.mouse={600,400};
    p.restart=true;
    for (int i=0;i<120;++i) {
        s.coat=i/30;
        p.button=i==15?2:(i==55?1:0);
        if (i<15 || i>=80) p.mouse.x+=i<15?18:-6;
        if (i>=60) p.mouse.y-=3;
        p.held=i>=55 && i<103;
        if (p.button) p.down=p.mouse;
        auto a=fast.render(s,p), b=reference.render(s,p);
        require(a.origin.x==b.origin.x && a.origin.y==b.origin.y && a.pose==b.pose,
                "Renderer state diverged");
        require(fast.pixels()==reference.pixels(),"Native silhouette changed pixels");
        p.restart=false;
    }
    puts("120 frames matched the reference JS contours byte-for-byte");
}
static void testEngine(Engine &engine) {
    std::vector<double> times;
    int hits=0, grabs=0;
    for (int i=0; i<4; ++i) {
        Settings settings;
        settings.coat=i;
        Sample p;
        p.screen={-1920,-360,0,720};
        p.mouse=p.down={-415,271};
        p.size=double(42+i*21);
        p.dt=1./120;
        p.restart=true;
        for (int j=0;j<3;++j) {
            bool hit=false;
            for (int n=0;n<78;++n) {
                p.button=n==0?j+1:0;
                auto start=Clock::now();
                auto frame=engine.render(settings,p);
                times.push_back(std::chrono::duration<double,std::milli>(Clock::now()-start).count());
                p.restart=false;
                if (!frame.contact) continue;
                const int x=p.down.x-frame.origin.x, y=p.down.y-frame.origin.y;
                require(engine.alpha(x,y)>128,"Missing paw at click location");
                if (!hit) ++hits;
                hit=true;
            }
            require(hit,"Missing strike");
        }
        // Establish a grip before the seam. A long jump from the preceding
        // click is a chase, during which the paw has not reached the mouse.
        p.down=p.mouse={-80,200};
        p.button=0;
        for (int n=0;n<76;++n) engine.render(settings,p);
        p.held=true;
        const auto startGrabs=grabs;
        for (int n=0;n<146;++n) {
            p.button=n==0?1:0;
            if (n>25) p.mouse.x+=n<85?2:-2;
            p.screen=p.mouse.x<0?RECT{-1920,-360,0,720}:RECT{0,0,1920,1080};
            p.size=(42+i*21)*(p.mouse.x<0?1.:1.5);
            auto frame=engine.render(settings,p);
            if (n>=50) {
                require(frame.pose=="drag","Dropped grip at monitor boundary");
                require(engine.alpha(p.mouse.x-frame.origin.x,p.mouse.y-frame.origin.y)>80,
                        "Disconnected grip across two screens");
                ++grabs;
            }
        }
        require(grabs-startGrabs==96,"Missing drag frames");
        settings.reduce=true;
        p.held=false;
        p.mouse={-900,150};
        p.screen={-1920,-360,0,720};
        engine.render(settings,p);
    }
    std::sort(times.begin(),times.end());
    printf("Native JS + GDI+: %d strikes, %d grip frames, median %.2f ms, P95 %.2f ms\n",
        hits,grabs,times[times.size()/2],times[times.size()*95/100]);
}
static void testPanel(Engine &engine) {
    // Only create disposable windows. Never post clicks or warp the real cursor.
    POINT p{GetSystemMetrics(SM_CXSCREEN)/2,GetSystemMetrics(SM_CYSCREEN)/2};
    // WindowFromPoint skips static text controls. Use a real hit-test target.
    auto base=CreateWindowExW(WS_EX_TOPMOST|WS_EX_NOACTIVATE|WS_EX_TOOLWINDOW,L"BUTTON",L"FollowMiao test",
        WS_POPUP,p.x-120,p.y-120,240,240,nullptr,nullptr,GetModuleHandleW(nullptr),nullptr);
    auto cat=panel();
    require(base && cat, "Window creation failed");
    auto original=GetForegroundWindow();
    ShowWindow(base,SW_SHOWNOACTIVATE);
    require(WindowFromPoint(p)==base,"Underlying test window was not hittable before overlay");
    Sample sample;
    sample.screen={0,0,p.x*2,p.y*2};
    sample.down=sample.mouse=p;
    sample.restart=true;
    sample.button=1;
    bool tested=false;
    for (int i=0;i<32;++i) {
        auto frame=engine.render(Settings{},sample);
        sample.restart=false;
        sample.button=0;
        engine.show(cat,frame.origin,255);
        if (!frame.contact) continue;
        require(IsWindowVisible(cat) && engine.alpha(p.x-frame.origin.x,p.y-frame.origin.y)>128,"Blank overlay");
        require(WindowFromPoint(p)==base,"Cat blocked underlying window");
        require(excluded(base,p),"Playground exclusion failed");
        tested=true;
    }
    require(tested && GetForegroundWindow()==original,"Overlay took focus or no contact");
    DestroyWindow(cat);
    DestroyWindow(base);
    puts("Click-through at visible contact pixel, exclusion and no activation OK");
}
static void testStartup() {
    namespace fs=std::filesystem;
    require(SUCCEEDED(CoInitializeEx(nullptr,COINIT_APARTMENTTHREADED)),"COM unavailable");
    // Use a real .lnk under a disposable test directory. No changes to
    // the user's actual Startup folder, even if the test exits early.
    wchar_t self[32768]{};
    require(GetModuleFileNameW(nullptr,self,DWORD(std::size(self)))>0,"Test executable missing");
    const auto dir=fs::path(self).parent_path()/(L"登录测试 "+std::to_wstring(GetCurrentProcessId()));
    require(fs::create_directory(dir),"Cannot create test directory");
    const auto link=dir/L"跟屁喵.lnk";
    const auto exe=dir/L"FollowMiao test.exe";
    fs::copy_file(self,exe);
    const StartupShortcut item{link.wstring(),exe.wstring()};
    require(item.state()==StartupState::Off && !fs::exists(link),"Unexpected default login item");
    require(item.setEnabled(false) && !fs::exists(link),"Disabling created an item");
    require(item.setEnabled(true) && item.state()==StartupState::On,"Startup shortcut creation failed");
    const auto stamp=fs::last_write_time(link);
    require(item.setEnabled(true) && fs::last_write_time(link)==stamp,"Re-enabled shortcut was rewritten");
    auto moved=item;
    moved.target=(dir/L"new location/FollowMiao.exe").wstring();
    require(moved.state()==StartupState::Moved && !moved.setEnabled(true),"Moved location was not detected");
    fs::remove(exe);
    require(moved.setEnabled(false) && !fs::exists(link),"Could not remove broken shortcut");
    {std::ofstream foreign(link);foreign<<"keep";}
    require(item.state()==StartupState::Conflict && !item.setEnabled(true) && !item.setEnabled(false)
            && fs::file_size(link)==4,"Unrelated startup file affected");
    fs::remove(link);
    fs::remove(dir);
    CoUninitialize();
    puts("Startup opt-in, --tray, Unicode paths, move, removal and collision protection OK (isolated directory)");
}
static void testWeb() {
    require(SUCCEEDED(CoInitializeEx(nullptr,COINIT_APARTMENTTHREADED)),"COM unavailable");
    auto hwnd=CreateWindowExW(0,L"STATIC",L"FollowMiao test",WS_OVERLAPPEDWINDOW,
        0,0,1040,740,nullptr,nullptr,GetModuleHandleW(nullptr),nullptr);
    require(hwnd!=nullptr,"Missing test host");
    bool ready=false,failed=false;
    Playground page;
    auto profile=std::filesystem::current_path()/L"test-webview";
    page.open(hwnd,profile.wstring(),[&](const std::wstring &s){
        ready=s==L"ready 1";
        failed=s==L"unavailable";
    });
    auto end=Clock::now()+std::chrono::seconds(15);
    while(!ready && !failed && Clock::now()<end){
        MSG msg{};
        while(PeekMessageW(&msg,nullptr,0,0,PM_REMOVE)){
            if(msg.message==WebError) failed=true;
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        MsgWaitForMultipleObjectsEx(0,nullptr,15,QS_ALLINPUT,MWMO_INPUTAVAILABLE);
    }
    if(ready) {page.sync(Settings{},2);page.syncStartup(StartupState::Off);}
    page.close();
    DestroyWindow(hwnd);
    CoUninitialize();
    require(ready,failed?"WebView2 navigation failed":"No ready message from embedded playground");
    puts("Bundled WebView2 playground and JS bridge ready");
}
static void testCursorArt() {
    // Each of LoadImage and DrawIconEx can round the premultiplied channels
    // down by one when resampling. Native sizes must match exactly.
    for(int size:{32,40,48,56,64,72,80,88,96,128}) {
        const bool resampled=size!=32 && size!=40 && size!=48 && size!=64 && size!=96;
        auto gold=[=](DWORD color){
            const DWORD target=0xffffc116u;
            for(int shift:{0,8,16,24}) {
                int diff=int((target>>shift)&255)-int((color>>shift)&255);
                if(diff<0 || diff>(resampled?2:0)) return false;
            }
            return true;
        };
        const auto preview=cursorPreview(size);
        require(preview.size()==18,"Missing cursor design");
        for (const auto &[role,image]:preview) {
            const auto &bitmap=image.bitmap;
            require(bitmap.size()>4 && bitmap[2]==DWORD(size) && bitmap[3]==DWORD(size),"Bad cursor size");
            require(bitmap[0]==DWORD(size/2) && bitmap[1]==DWORD(size/2),"Invalid cursor hotspot");
            size_t hot=4+size_t(bitmap[1])*bitmap[2]+bitmap[0];
            require(hot<bitmap.size() && (bitmap[4]>>24)==0 && (bitmap[hot]>>24)>220,
                    "Invalid cursor transparency");
            if(role==32512 || role==32514 || role==32650) {
                require(gold(bitmap[hot]),"Normal/working/busy hotspot must be gold");
            }
            if(role==32514 || role==32650) {
                std::set<std::vector<DWORD>> distinct(image.frames.begin(),image.frames.end());
                require(distinct.size()==24,"Missing native animation frames");
                for(const auto &frame:image.frames) {
                    require(gold(frame[16*32+16]) && frame[16*32+16]==image.frames.front()[16*32+16],
                            "Animated hotspot moved");
                }
            } else require(image.frames.empty(),"Static cursor moved");
        }
        require(preview.at(32514)!=preview.at(32650),"Wait and background indicators are identical");
        printf("Checked 18 designs at %d px, both animated roles have 24 frames and fixed hotspots\n",size);
    }
}
static void testCursor(bool drop) {
    auto before=cursorSnapshot();
    auto expected=cursorPreview(std::clamp(GetSystemMetrics(SM_CXCURSOR),24,256));
    require(!before.at(32512).empty() && !before.at(32514).empty() && !before.at(32650).empty(),
            "Missing system arrow or wait cursors");
    CursorGuard guard;
    require(guard.enable(true) && guard.alive(),"Could not start cursor guard");
    auto during=cursorSnapshot();
    int matched=0,changed=0,missed=0;
    for (const auto &[id,image]:during) {
        if (before.at(id).empty()) continue;
        if (image!=expected.at(id)) {
            fprintf(stderr,"Stock role %lu did not match the expected cursor\n",id);
            ++missed;
        } else ++matched;
        if (image!=before.at(id)) ++changed;
        if (id==32514 || id==32650)
            printf("Cursor %lu: %zu sampled frames before, %zu with FollowMiao\n",
                   id,before.at(id).frames.size(),image.frames.size());
    }
    if (drop) ExitProcess(0); // Deliberately bypass destructors in this test child.
    require(guard.enable(false) && !guard.alive(),"Cursor restoration failed");
    require(before==cursorSnapshot(),"Changed pixels after stopping");
    printf("%d matched, %d changed, exact recovery including animation frames OK\n",matched,changed);
    require(!missed,"Some cursor roles were not replaced");
    wchar_t path[32768]{};
    require(GetModuleFileNameW(nullptr,path,DWORD(std::size(path)))>0,"Test path missing");
    auto command=L"\""+std::wstring(path)+L"\" --drop-cursor-owner";
    STARTUPINFOW info{};
    info.cb=sizeof(info);
    PROCESS_INFORMATION child{};
    require(CreateProcessW(path,command.data(),nullptr,nullptr,FALSE,CREATE_NO_WINDOW,
        nullptr,nullptr,&info,&child)!=FALSE,"Cannot launch recovery test child");
    WaitForSingleObject(child.hProcess,INFINITE);
    DWORD status=1;
    GetExitCodeProcess(child.hProcess,&status);
    CloseHandle(child.hThread);
    CloseHandle(child.hProcess);
    for(int n=0;n<100 && before!=cursorSnapshot();++n) Sleep(30);
    require(!status && before==cursorSnapshot(),"No recovery after abrupt owner exit");
    puts("Cursor images, animations and hotspots restored after abrupt owner exit");
}
int main(int argc, char **argv) {
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    if (int result=cursorHelper(); result>=0) return result;
    if (argc==2 && std::string(argv[1])=="--web") {
        try { testWeb(); return 0; }
        catch (const std::exception &e) { fprintf(stderr,"%s\n",e.what()); return 1; }
    }
    Gdiplus::GdiplusStartupInput startup;
    ULONG_PTR token{};
    if (Gdiplus::GdiplusStartup(&token,&startup,nullptr)!=Gdiplus::Ok) return 1;
    int rc=0;
    try {
        const std::string option=argc==2?argv[1]:"";
        if (option=="--cursor" || option=="--drop-cursor-owner") {
            testCursor(option=="--drop-cursor-owner");
        } else {
            testStartup();
            testCursorArt();
            Engine engine;
            comparePixels(engine);
            testEngine(engine);
            if (option=="--panel") testPanel(engine);
        }
    } catch (const std::exception &e) {
        fprintf(stderr,"Test failed: %s\n",e.what());
        rc=1;
    }
    Gdiplus::GdiplusShutdown(token);
    return rc;
}
