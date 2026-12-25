import AppKit

// This object lives on the UI main queue. The worker owns the monitor,
// animation, panel and display link, even when this queue is suspended.
final class DesktopClient {
    private let fallbackSource: ()->String
    private var pipe: DesktopPipe?
    private var worker: Process?
    private var local: DesktopSession?
    private var settings: DesktopSettings?
    private var serial=0
    private var uiProbe: FrameTrace?
    private var completion: ((String)->Void)?
    private(set) var ready=false
    var recording:Bool { completion != nil }
    var independent:Bool { worker != nil && ready }

    init(helper:URL, fallbackSource:@escaping ()->String) {
        self.fallbackSource=fallbackSource
        let process=Process(),commands=Pipe(),reports=Pipe()
        process.executableURL=helper
        process.standardInput=commands
        process.standardOutput=reports
        process.terminationHandler={ [weak self] ended in
            DispatchQueue.main.async {
                guard let self,self.worker===ended else{return}
                self.useFallback()
            }
        }
        do {try process.run()} catch {useFallback();return}
        try? commands.fileHandleForReading.close()
        try? reports.fileHandleForWriting.close()
        worker=process
        let channel=DesktopPipe(reading:reports.fileHandleForReading,writing:commands.fileHandleForWriting)
        pipe=channel
        channel.receive(DesktopReply.self,handle:{ [weak self] reply in
            guard let self,self.worker===process else{return}
            self.receive(reply)
        },ended:{ [weak self] in
            guard self?.worker===process else{return}
            // Closing stdin also shuts down a helper with a broken return pipe.
            channel.close()
        })
        DispatchQueue.main.asyncAfter(deadline:.now()+5) { [weak self] in
            guard let self,self.worker===process,!self.ready,process.isRunning else{return}
            process.terminate()
        }
    }

    private func useFallback() {
        worker=nil
        pipe?.close()
        pipe=nil
        let session=DesktopSession(source:fallbackSource()) { [weak self] in self?.receive($0) }
        local=session
        if let settings {session.receive(.configure(settings))}
        ready=true
        if recording {complete("独立桌面进程已退出，本次计时中断。已切换为兼容模式。")}
    }

    private func send(_ command:DesktopCommand) {
        if let local {local.receive(command)}
        else {pipe?.send(command)}
    }

    func update(_ value:DesktopSettings) {
        guard settings != value else{return}
        settings=value
        send(.configure(value))
    }

    func begin(_ callback:@escaping (String)->Void) {
        guard !recording else{return}
        serial+=1
        completion=callback
        if local==nil {
            uiProbe=FrameTrace()
            uiProbe?.startProbes()
        }
        send(.begin(serial))
        // The normal 20-second deadline is in the desktop, not the UI.
        timeout(id:serial,after:25)
    }

    func finish() {
        guard recording else{return}
        send(.finish(serial))
        timeout(id:serial,after:3)
    }

    private func timeout(id:Int,after delay:Double) {
        DispatchQueue.main.asyncAfter(deadline:.now()+delay) { [weak self] in
            guard let self,self.recording,self.serial==id else{return}
            self.complete("本次计时未能及时返回。请检查桌面跟随是否仍在运行。")
        }
    }

    private func receive(_ reply:DesktopReply) {
        switch reply {
        case .ready: ready=true
        case .report(let id,let report):
            guard recording,id==serial else{return}
            func ms(_ time:Double?)->String {
                time.map{String(format:"%.1f ms",$0*1000)} ?? "无样本"
            }
            let version=(Bundle.main.object(forInfoDictionaryKey:"CFBundleShortVersionString") as? String).map{" · "+$0} ?? ""
            var lines=[local==nil ? "独立桌面进程"+version:"兼容模式 · 与互动窗口共用主队列",report.text]
            if let uiProbe {
                lines.append("全程主队列最长等待，桌面 \(ms(report.peakWait))，互动窗口 \(ms(uiProbe.peakQueueWait()))")
                if report.gapEnd>report.gapStart {
                    let overlap=uiProbe.peakQueueWait(from:report.gapStart,to:report.gapEnd)
                    lines.append("与桌面最长更新间隔重叠的互动窗口探针，最长等待 \(ms(overlap))")
                }
            }
            complete(lines.joined(separator:"\n"))
        }
    }

    private func complete(_ message:String) {
        let callback=completion
        completion=nil
        uiProbe?.stopProbes()
        uiProbe=nil
        callback?(message)
    }

    func shutdown() {
        completion=nil
        uiProbe?.stopProbes()
        uiProbe=nil
        local?.stop()
        local=nil
        worker=nil
        pipe?.close()
        pipe=nil
        ready=false
    }
}
