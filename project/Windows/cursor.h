#pragma once
#include <windows.h>
#include <map>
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
struct CursorImage {
    std::vector<DWORD> bitmap;
    std::vector<std::vector<DWORD>> frames;
    bool operator==(const CursorImage &other) const {
        return bitmap==other.bitmap && frames==other.frames;
    }
    bool operator!=(const CursorImage &other) const { return !(*this==other); }
    bool empty() const { return bitmap.empty(); }
};
using CursorSet=std::map<DWORD,CursorImage>;
CursorSet cursorSnapshot();
CursorSet cursorPreview(int size);
}
