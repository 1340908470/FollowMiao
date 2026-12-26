#include "startup.h"
#include <windows.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <wrl/client.h>

namespace miao {
namespace {
using Microsoft::WRL::ComPtr;
constexpr wchar_t Description[]=L"跟屁喵 · 登录后在托盘运行 (FollowMiao)";
constexpr wchar_t Arguments[]=L"--tray";

ComPtr<IShellLinkW> shellLink() {
    ComPtr<IShellLinkW> shortcut;
    CoCreateInstance(CLSID_ShellLink,nullptr,CLSCTX_INPROC_SERVER,IID_PPV_ARGS(&shortcut));
    return shortcut;
}
}

StartupShortcut StartupShortcut::currentUser(bool createFolder) {
    std::wstring path(32768,0);
    DWORD count=GetModuleFileNameW(nullptr,path.data(),DWORD(path.size()));
    if (!count || count>=path.size()) return {};
    path.resize(count);
    PWSTR folder=nullptr;
    auto hr=SHGetKnownFolderPath(FOLDERID_Startup,createFolder?KF_FLAG_CREATE:KF_FLAG_DONT_VERIFY,nullptr,&folder);
    std::wstring file;
    if (SUCCEEDED(hr) && folder) file=std::wstring(folder)+L"\\跟屁喵.lnk";
    CoTaskMemFree(folder);
    return {file,path};
}

StartupState StartupShortcut::state() const {
    if (link.empty() || target.empty()) return StartupState::Unavailable;
    auto attrs=GetFileAttributesW(link.c_str());
    if (attrs==INVALID_FILE_ATTRIBUTES) {
        auto err=GetLastError();
        return err==ERROR_FILE_NOT_FOUND || err==ERROR_PATH_NOT_FOUND ? StartupState::Off : StartupState::Unavailable;
    }
    if (attrs & (FILE_ATTRIBUTE_DIRECTORY|FILE_ATTRIBUTE_REPARSE_POINT)) return StartupState::Conflict;
    auto shortcut=shellLink();
    ComPtr<IPersistFile> file;
    if (!shortcut || FAILED(shortcut.As(&file))) return StartupState::Unavailable;
    // Never resolve or launch an unknown target. Only remove our own item,
    // identified independently of the install folder of this portable app.
    wchar_t desc[MAX_PATH]{}, args[MAX_PATH]{}, path[MAX_PATH]{};
    if (FAILED(file->Load(link.c_str(),STGM_READ)) ||
        FAILED(shortcut->GetDescription(desc,MAX_PATH)) || wcscmp(desc,Description) ||
        FAILED(shortcut->GetArguments(args,MAX_PATH)) || wcscmp(args,Arguments) ||
        shortcut->GetPath(path,MAX_PATH,nullptr,SLGP_RAWPATH)!=S_OK || !path[0]) return StartupState::Conflict;
    return _wcsicmp(path,target.c_str()) ? StartupState::Moved : StartupState::On;
}

bool StartupShortcut::setEnabled(bool enabled) const {
    const auto before=state();
    if (!enabled) {
        if (before==StartupState::Off) return true;
        return registered(before) && DeleteFileW(link.c_str()) && state()==StartupState::Off;
    }
    if (before==StartupState::On) return true;
    if (before!=StartupState::Off || target.size()>=MAX_PATH) return false;

    auto shortcut=shellLink();
    ComPtr<IPersistStream> data;
    if (!shortcut || FAILED(shortcut->SetPath(target.c_str())) ||
        FAILED(shortcut->SetArguments(Arguments)) || FAILED(shortcut->SetDescription(Description)) ||
        FAILED(shortcut.As(&data))) return false;
    // Create exclusively. A same-named item appearing since state() was
    // checked must never be truncated or replaced.
    ComPtr<IStream> stream;
    if (FAILED(SHCreateStreamOnFileEx(link.c_str(),STGM_WRITE|STGM_SHARE_EXCLUSIVE|STGM_FAILIFTHERE,
                                      FILE_ATTRIBUTE_NORMAL,TRUE,nullptr,&stream))) return false;
    bool saved=SUCCEEDED(data->Save(stream.Get(),TRUE)) && SUCCEEDED(stream->Commit(STGC_DEFAULT));
    stream.Reset();
    if (saved && state()==StartupState::On) return true;
    DeleteFileW(link.c_str());
    return false;
}
} // namespace miao
