#pragma once
#include <windows.h>
#include <chrono>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

namespace miao {
using Clock = std::chrono::steady_clock;
constexpr UINT WorkerError = WM_APP + 2;
constexpr UINT ShowMain = WM_APP + 3;
struct Settings {
    int coat = 0, scale = 100, rate = 100;
    bool prints = false, reduce = false, enabled = true, dot = false;
    bool valid() const {
        return coat >= 0 && coat < 4 && scale >= 65 && scale <= 160 && rate >= 50 && rate <= 160;
    }
};
struct Sample {
    double dt = 1.0/60, size = 56;
    POINT mouse{}, down{};
    RECT screen{};
    int button = 0;
    bool held = false, restart = false;
};
struct Frame {
    POINT origin{};
    std::string pose;
    bool moving = false, contact = false;
};
std::string resource(int id);
std::wstring wide(const std::string &s);
class Engine {
    struct Impl;
    std::unique_ptr<Impl> impl;
public:
    explicit Engine(bool accelerate = true);
    ~Engine();
    Frame render(const Settings &settings, const Sample &sample);
    BYTE alpha(int x, int y) const;
    std::vector<BYTE> pixels() const;
    void show(HWND window, POINT origin, BYTE opacity);
};
HWND panel();
bool excluded(HWND owner, POINT point);
class CursorVisibility {
    HCURSOR sampled=nullptr;
    Clock::time_point refresh{};
    bool hasPixels=true;
public:
    bool visible(const CURSORINFO &info, Clock::time_point now);
};
class Desktop {
    decltype(&GetCursorInfo) queryCursor;
    std::mutex mutex;
    Settings current;
    HANDLE wake = nullptr;
    bool quitting = false;
    std::thread worker;
    void run(HWND owner);
public:
    explicit Desktop(decltype(&GetCursorInfo) query=GetCursorInfo);
    ~Desktop();
    void start(HWND owner, Settings initial);
    void update(Settings settings);
    void stop();
};
} // namespace miao
