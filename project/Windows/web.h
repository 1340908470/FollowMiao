#pragma once
#include "miao.h"
#include "startup.h"
#include <functional>
namespace miao {
constexpr UINT WebError=WM_APP+6;
class Playground {
    struct State;
    std::shared_ptr<State> state;
public:
    void open(HWND owner, const std::wstring &profile,
              std::function<void(const std::wstring&)> receive);
    void resize();
    void sync(const Settings &s, int preview);
    void syncStartup(StartupState value);
    void close();
};
} // namespace miao
