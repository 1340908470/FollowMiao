import AppKit

// The same session also supports the in-process fallback, so timing and
// settings have identical semantics when the helper cannot be started.
final class DesktopSession {
    let pet: Companion
    private let reply: (DesktopReply)->Void
    private var recording: Int?
    private var deadline: Timer?

    init(source:String, reply:@escaping (DesktopReply)->Void) {
        self.pet=Companion(source:source)
        self.reply=reply
    }

    func receive(_ command:DesktopCommand) {
        switch command {
        case .configure(let settings):
            guard settings.choices.valid else{return}
            pet.choices=settings.choices
            pet.excludedFrame=settings.excludedFrame
            pet.setRunning(settings.enabled)
        case .begin(let id):
            deadline?.invalidate()
            recording=id
            pet.trace=FrameTrace()
            let timer=Timer(timeInterval:20,repeats:false) { [weak self] _ in self?.finish(id) }
            RunLoop.main.add(timer,forMode:.common)
            deadline=timer
        case .finish(let id):
            finish(id)
        }
    }

    private func finish(_ id:Int) {
        guard id==recording,let trace=pet.trace else{return}
        deadline?.invalidate()
        deadline=nil
        recording=nil
        pet.trace=nil
        let summary=trace.summarize()
        let report=DesktopReport(text:trace.report(summary),gapStart:summary.gapStart,
                                 gapEnd:summary.gapEnd,peakWait:trace.peakQueueWait(),
                                 allDraws:summary.allDraws,allDrawGap:summary.allDrawGap)
        reply(.report(id,report))
    }

    func stop() {
        deadline?.invalidate()
        deadline=nil
        recording=nil
        pet.trace=nil
        pet.setRunning(false)
    }
}
