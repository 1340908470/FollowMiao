#pragma once
#include <string>

namespace miao {
enum class StartupState { Off, On, Moved, Conflict, Unavailable };
inline bool registered(StartupState state) {
    return state==StartupState::On || state==StartupState::Moved;
}

// Only the current user's visible shortcut. Tests supply an isolated path.
struct StartupShortcut {
    std::wstring link, target;
    static StartupShortcut currentUser(bool createFolder=false);
    StartupState state() const;
    bool setEnabled(bool enabled) const;
};
}
