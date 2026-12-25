#pragma once
#include <windows.h>
#include <string>
#include <vector>

namespace miao {
// Returns -1 for an ordinary launch. The same binary is the recovery helper.
int cursorHelper();
class CursorGuard {
    HANDLE child=nullptr, stop=nullptr;
public:
    CursorGuard()=default;
    CursorGuard(const CursorGuard&)=delete;
    CursorGuard& operator=(const CursorGuard&)=delete;
    ~CursorGuard();
    bool enable(bool on);
    bool alive() const;
};
using CursorImage=std::vector<DWORD>;
std::vector<CursorImage> cursorSnapshot();
}
