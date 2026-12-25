import Foundation

// Local measurements only. No locations, screenshots, app names or keys.
// The report uses times relative to button-down. Nothing is written by the app.
final class FrameTrace {
    static var time:Double { ProcessInfo.processInfo.systemUptime }
    final class Frame {
        let start,interval: Double
        var moved=false, trigger=false, held=false, still=false, impact=false
        var backup=false,signalGap=0.0
        var eventDelay:Double?
        var hz=0, queued=0, ticket=0, number=0
        var phase = -1.0, id=""
        var stepStart=0.0, stepEnd=0.0, updateEnd=0.0, drawStart=0.0, drawEnd=0.0
        init(_ start:Double, _ interval:Double) {self.start=start;self.interval=interval}
    }
    // During the opt-in trace only, post at most one main-queue ping at
    // once. Keep a second clock so the display link is not timing itself.
    private struct Probe { let sent,received:Double }
    private var probes=[Probe]()
    private var clock:DispatchSourceTimer?
    // Record all background ticks, including the first one after a
    // process-wide pause while a previous ping is still pending.
    private let lock=NSLock()
    private var ticks=[Double]()
    func recordTick(_ t:Double) {
        lock.lock();ticks.append(t);lock.unlock()
    }
    private func snapshotTicks()->[Double] {
        lock.lock();defer{lock.unlock()}
        return ticks
    }
    func startProbes() {
        guard clock==nil else{return}
        let queue=DispatchQueue(label:"FollowCat.trace.clock",qos:.userInitiated)
        let source=DispatchSource.makeTimerSource(queue:queue)
        let ready=DispatchSemaphore(value:1)
        recordTick(Self.time)
        source.schedule(deadline:.now()+0.010,repeating:.milliseconds(10),leeway:.milliseconds(1))
        source.setEventHandler{[weak self] in
            let now=FrameTrace.time
            self?.recordTick(now)
            guard ready.wait(timeout:.now()) == .success else{return}
            DispatchQueue.main.async { [weak self] in
                defer {ready.signal()}
                guard let self,self.clock != nil else{return}
                self.noteProbe(sent:now,received:FrameTrace.time)
            }
        }
        clock=source
        source.resume()
    }
    func noteProbe(sent:Double,received:Double){
        probes.append(Probe(sent:sent,received:received))
    }
    func peakQueueWait(from start:Double=0, to end:Double = .infinity)->Double? {
        probes.lazy.filter { $0.received>=start && $0.sent<=end }.map { $0.received-$0.sent }.max()
    }
    func stopProbes(){
        clock?.cancel();clock=nil
    }
    deinit {clock?.cancel()}
    private var next=0
    private(set) var frames=[Frame]()
    func begin(_ now:Double,interval:Double)->Frame {
        if frames.count>=12000 { frames.removeFirst(2000) }
        let f=Frame(now,interval)
        next+=1;f.number=next
        frames.append(f)
        return f
    }
    private func ms(_ value:Double)->String { String(format:"%.1f",value*1000) }
    struct Summary {
        var clicks=0,polled=0,draws=0,skips=0,queued=0,missing=0,merged=0
        var worst=0,slowest=0,peakInput=0.0,firstDraw=0.0,impact=0.0
        var longTick=0.0,longWait=0.0,longStep=0.0,longPaint=0.0,still=0.0
        // Whole-session cadence includes idle time. The original draw
        // counts and gaps below are limited to click windows.
        var allDraws=0, allDrawGap:Double?
        var gaps=[Double](), details=[String]()
        var backupCount=0,maxSignalGap=0.0,slowUpdate=0.0
        var gapStart=0.0,gapEnd=0.0,gapIndex=0,probes=0,mainWait=0.0,clockGap=0.0
        var inputGap=0.0,windowGap=0.0
        mutating func observeTick(_ a:Frame,_ b:Frame) {
            let delta=b.start-a.start
            if delta>longTick {
                longTick=delta;gapStart=a.start;gapEnd=b.start;gapIndex=clicks
            }
        }
    }
    func summarize(verbose:Bool=false)->Summary {
        var s=Summary()
        // Follow a click through the queue, even when the next button-down
        // precedes this click's first drawn contact. A drag may have no hit.
        var hits=[Int:Double](),nextDraw=[Int:Double]()
        var calculated=Set<Int>()
        var first:Double?
        for f in frames.reversed(){
            if f.impact && f.ticket>0 {calculated.insert(f.ticket)}
            if f.drawEnd>0 {
                s.allDraws+=1
                if let next=first {s.allDrawGap=max(s.allDrawGap ?? 0,next-f.drawStart)}
                first=f.drawStart
                if f.impact && f.ticket>0 {hits[f.ticket]=f.drawStart}
            }
            if f.trigger {nextDraw[f.number]=first}
        }
        var deadline = -1.0,freeze=0.0,largest=0.0
        var previous:Frame?,drawn:Frame?
        var window:Frame?
        // Use a continuous timeline. Never drop the long gap between the
        // final frame for one click and the first frame for its successor.
        for f in frames {
            let continuing=window != nil && f.start<=deadline
            if !continuing && window != nil {
                if let before=previous,before.start<=deadline {
                    s.observeTick(before,f)
                }
                // A delayed draw may be the first sample outside the window.
                if let prior=drawn,prior.drawStart<=deadline && f.drawEnd>0 {
                    s.gaps.append(f.drawStart-prior.drawStart)
                    if f.drawStart-prior.drawStart >= largest {largest=f.drawStart-prior.drawStart;s.worst=s.clicks}
                }
                window=nil;previous=nil;drawn=nil;freeze=0
            }
            if f.trigger {
                s.clicks+=1
                deadline=f.start+0.55
                window=f
                if f.eventDelay==nil {s.polled+=1}
                let lag=f.eventDelay ?? 0
                s.peakInput=max(s.peakInput,lag)
                if let d=nextDraw[f.number]{s.firstDraw=max(s.firstDraw,d-f.start+lag)}
                var contact="—"
                if let t=hits[f.number] {
                    let elapsed=t-f.start+lag
                    contact=ms(elapsed)
                    if elapsed>s.impact {s.impact=elapsed;s.slowest=s.clicks}
                } else if calculated.contains(f.number){s.merged+=1}
                else {s.missing+=1}
                if verbose {
                    s.details.append("#\(s.clicks) t \(ms(f.start-frames[0].start)) hz \(f.hz) triggerLag \(f.eventDelay.map(ms) ?? "poll") impact \(contact)")
                }
            }
            guard let start=window else {continue}
            if let before=previous {
                let tick=f.start-before.start
                s.observeTick(before,f)
                freeze=f.still && tick<0.040 ? freeze+tick:0
                s.still=max(s.still,freeze)
            }
            previous=f
            if f.backup {s.backupCount+=1}
            s.maxSignalGap=max(s.maxSignalGap,f.signalGap)
            s.slowUpdate=max(s.slowUpdate,f.updateEnd-f.start)
            if f.stepStart>0 {
                s.inputGap=max(s.inputGap,f.stepStart-f.start)
                s.windowGap=max(s.windowGap,f.updateEnd-f.stepEnd)
            }
            s.longStep=max(s.longStep,f.stepEnd-f.stepStart)
            s.queued=max(s.queued,f.queued)
            if f.drawEnd>0 {
                s.draws+=1
                s.longWait=max(s.longWait,f.drawStart-f.start)
                s.longPaint=max(s.longPaint,f.drawEnd-f.drawStart)
                if let last=drawn {
                    let gap=f.drawStart-last.drawStart
                    if gap >= largest {largest=gap;s.worst=s.clicks}
                    s.gaps.append(gap)
                }
                drawn=f
            }else{s.skips+=1}
            if verbose {
                let desc=[ms(f.start-start.start),f.id,String(format:"%.3f",f.phase),f.held ? "held":"up",f.impact ? "hit":"-",f.still ? "still":"-",ms(f.stepStart-f.start),ms(f.stepEnd-f.stepStart),ms(f.updateEnd-f.stepEnd),f.drawEnd>0 ? ms(f.drawStart-f.start):"-",ms(f.drawEnd-f.drawStart),f.moved ? "move":"-"]
                s.details.append(desc.joined(separator:" "))
            }
        }
        // Correlate only with the longest interval, not the worst
        // main-queue latency from a completely different click.
        for p in probes where p.received>=s.gapStart && p.sent<=s.gapEnd {
            s.mainWait=max(s.mainWait,p.received-p.sent);s.probes+=1
        }
        let timeline=snapshotTicks()
        for (t0,t1) in zip(timeline,timeline.dropFirst()) where t1>=s.gapStart && t0<=s.gapEnd {
            s.clockGap=max(s.clockGap,t1-t0)
        }
        s.gaps.sort()
        return s
    }
    func report(verbose:Bool=false)->String {
        report(summarize(verbose:verbose))
    }
    func report(_ s:Summary)->String {
        if s.clicks==0 {
            let gap=s.allDrawGap.map { "，最长绘制间隔 " + ms($0) + " ms（含待机）" } ?? ""
            return "没有收到桌面点击。请打开桌面跟随，在其他应用里点击。全程更新 \(frames.count) 次，绘制 \(s.allDraws) 帧\(gap)。未测屏幕最终显示。"
        }
        guard !s.gaps.isEmpty else{return "收到了 \(s.clicks) 次点击，但连续绘制样本不足。请再次排查。"}
        let middle=ms(s.gaps[s.gaps.count/2]),p95=ms(s.gaps[s.gaps.count*95/100])
        let peak=ms(s.gaps.last!)
        let hit=s.slowest==0 ? "无落爪样本":"最长 \(ms(s.impact)) ms（第 \(s.slowest) 次）"
        let main=s.probes>0 ? ms(s.mainWait)+" ms":"无样本"
        let clockGap=s.clockGap>0 ? ms(s.clockGap)+" ms":"无样本"
        let info=[
            "跟屁喵 · 点击后 550 毫秒，共 \(s.clicks) 次点击，绘制 \(s.draws) 帧",
            "绘制间隔中位数 \(middle) ms，P95 \(p95) ms，最长 \(peak) ms（第 \(s.worst) 次附近）",
            "更新间隔最长 \(ms(s.longTick)) ms，更新到绘制最长 \(ms(s.longWait)) ms",
            "最长更新间隔在第 \(s.gapIndex) 次附近，同段主队列等待 \(main)，后台计时间隔 \(clockGap)",
            "显示回调间隔最长 \(ms(s.maxSignalGap)) ms，备用刷新 \(s.backupCount) 帧",
            "更新执行最长 \(ms(s.slowUpdate)) ms，其中输入与屏幕查询最长 \(ms(s.inputGap)) ms，窗口处理最长 \(ms(s.windowGap)) ms",
            "动作计算最长 \(ms(s.longStep)) ms，单帧绘制最长 \(ms(s.longPaint)) ms",
            "动作近似静止最长 \(ms(s.still)) ms，最多排队 \(s.queued) 次",
            "按下到处理最长 \(ms(s.peakInput)) ms，到首绘最长 \(ms(s.firstDraw)) ms",
            "按下到落爪\(hit)，落爪已算未绘 \(s.merged) 次，未到落爪 \(s.missing) 次（含拖动或计时截断）",
            "未单独绘制 \(s.skips) 帧。\(s.polled) 次按键轮询从检测时计时。未测屏幕最终显示。"
        ]
        return (info+s.details).joined(separator:"\n")
    }
}
