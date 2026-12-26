#include "web.h"
#include <wrl.h>
#include <WebView2.h>
#include <sstream>

namespace miao {
using Microsoft::WRL::ComPtr;
using Microsoft::WRL::Callback;

struct Playground::State : std::enable_shared_from_this<State> {
    HWND hwnd = nullptr;
    ComPtr<ICoreWebView2Controller> controller;
    ComPtr<ICoreWebView2> view;
    std::function<void(const std::wstring&)> receive;
    bool ready = false;
    int lastPreview = -1;
    std::wstring lastPrefs;

    void fail() {
        if (controller) controller->Close();
        controller.Reset();
        view.Reset();
        ready=false;
        if (hwnd) receive(L"unavailable");
    }
    void resize() {
        if (!controller) return;
        RECT rc{};
        GetClientRect(hwnd,&rc);
        controller->put_Bounds(rc);
    }
    void attach(ICoreWebView2Controller *control) {
        controller=control;
        if (FAILED(control->get_CoreWebView2(&view)) || !view) return fail();
        ComPtr<ICoreWebView2Settings> settings;
        if (SUCCEEDED(view->get_Settings(&settings))) {
            settings->put_AreDefaultContextMenusEnabled(FALSE);
            settings->put_AreDevToolsEnabled(FALSE);
            settings->put_AreHostObjectsAllowed(FALSE);
            settings->put_IsZoomControlEnabled(FALSE);
            settings->put_IsStatusBarEnabled(FALSE);
        }
        // Only this immutable, in-memory page may send preference messages.
        EventRegistrationToken token{};
        HRESULT hr=view->add_NavigationStarting(Callback<ICoreWebView2NavigationStartingEventHandler>(
            [initial=true](ICoreWebView2*,ICoreWebView2NavigationStartingEventArgs* e) mutable ->HRESULT {
                LPWSTR url=nullptr;
                e->get_Uri(&url);
                // NavigateToString reports a data: navigation before exposing
                // the resulting document to the host as about:blank.
                if (!initial || !url || (wcscmp(url,L"about:blank") && wcsncmp(url,L"data:text/html",14)))
                    e->put_Cancel(TRUE);
                initial=false;
                CoTaskMemFree(url);
                return S_OK;
            }).Get(),&token);
        if (FAILED(hr)) return fail();
        view->add_NewWindowRequested(Callback<ICoreWebView2NewWindowRequestedEventHandler>(
            [](ICoreWebView2*,ICoreWebView2NewWindowRequestedEventArgs* e)->HRESULT {
                e->put_Handled(TRUE);
                return S_OK;
            }).Get(),&token);
        auto weak=weak_from_this();
        view->add_NavigationCompleted(Callback<ICoreWebView2NavigationCompletedEventHandler>(
            [weak](ICoreWebView2*,ICoreWebView2NavigationCompletedEventArgs *e)->HRESULT {
                BOOL success=FALSE;
                e->get_IsSuccess(&success);
                if (auto s=weak.lock(); s && s->hwnd && !s->ready && !success)
                    PostMessageW(s->hwnd,WebError,0,0);
                return S_OK;
            }).Get(),&token);
        hr=view->add_WebMessageReceived(Callback<ICoreWebView2WebMessageReceivedEventHandler>(
            [weak](ICoreWebView2*,ICoreWebView2WebMessageReceivedEventArgs *e)->HRESULT {
                auto s=weak.lock();
                if (!s || !s->hwnd) return S_OK;
                LPWSTR source=nullptr, text=nullptr;
                e->get_Source(&source);
                if (source && wcscmp(source,L"about:blank")==0 &&
                    SUCCEEDED(e->TryGetWebMessageAsString(&text)) && text && wcslen(text)<96) {
                    if (wcscmp(text,L"ready 1")==0) {
                        s->ready=true;
                        s->lastPreview=-1;
                        s->lastPrefs.clear();
                    }
                    if (s->ready) s->receive(text);
                }
                CoTaskMemFree(source);
                CoTaskMemFree(text);
                return S_OK;
            }).Get(),&token);
        if (FAILED(hr)) return fail();
        resize();
        controller->put_IsVisible(IsWindowVisible(hwnd) && !IsIconic(hwnd));
        try {
            if (FAILED(view->NavigateToString(wide(resource(102)).c_str()))) fail();
        } catch (...) { fail(); }
    }
};

void Playground::open(HWND hwnd,const std::wstring &profile,
                      std::function<void(const std::wstring&)> receive) {
    state=std::make_shared<State>();
    state->hwnd=hwnd;
    state->receive=std::move(receive);
    auto weak=state->weak_from_this();
    HRESULT hr=CreateCoreWebView2EnvironmentWithOptions(nullptr,profile.c_str(),nullptr,
        Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(
            [weak](HRESULT status,ICoreWebView2Environment *env)->HRESULT {
                auto s=weak.lock();
                if (!s || !s->hwnd) return S_OK;
                if (FAILED(status) || !env) { s->fail(); return S_OK; }
                HRESULT result=env->CreateCoreWebView2Controller(s->hwnd,
                    Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(
                        [weak](HRESULT code,ICoreWebView2Controller *control)->HRESULT {
                            if (auto instance=weak.lock(); instance && instance->hwnd) {
                                if (FAILED(code) || !control) instance->fail();
                                else instance->attach(control);
                            }
                            return S_OK;
                        }).Get());
                if (FAILED(result)) s->fail();
                return S_OK;
            }).Get());
    if (FAILED(hr)) state->fail();
}
void Playground::resize() { if (state) state->resize(); }

void Playground::sync(const Settings &s, int preview) {
    if (!state || !state->ready || !state->view) return;
    if (preview!=state->lastPreview) {
        state->controller->put_IsVisible(preview!=0);
        auto msg=L"{\"preview\":"+std::to_wstring(preview)+L"}";
        state->view->PostWebMessageAsJson(msg.c_str());
        state->lastPreview=preview;
    }
    std::wostringstream json;
    json << std::boolalpha << L"{\"prefs\":{\"coat\":" << s.coat
         << L",\"scale\":" << s.scale << L",\"rate\":" << s.rate << L",\"reduce\":" << s.reduce
         << L",\"prints\":" << s.prints << L"},\"enabled\":" << s.enabled << L",\"dot\":" << s.dot << L"}";
    if (state->lastPrefs!=json.str()) {
        state->lastPrefs=json.str();
        state->view->PostWebMessageAsJson(state->lastPrefs.c_str());
    }
}
void Playground::syncStartup(StartupState value) {
    if (!state || !state->ready || !state->view) return;
    const wchar_t *name=L"unavailable";
    switch(value) {
    case StartupState::On: name=L"on"; break;
    case StartupState::Off: name=L"off"; break;
    case StartupState::Moved: name=L"moved"; break;
    case StartupState::Conflict: name=L"conflict"; break;
    case StartupState::Unavailable: break;
    }
    auto json=std::wstring(L"{\"startup\":\"")+name+L"\"}";
    state->view->PostWebMessageAsJson(json.c_str());
}
void Playground::close() {
    if (!state) return;
    state->hwnd=nullptr;
    if (state->controller) state->controller->Close();
    state.reset();
}
} // namespace miao
