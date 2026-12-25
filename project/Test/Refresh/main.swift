import Foundation
import Dispatch

// Synthetic call times at different phases of the display clock. This part
// exercises the gate only and never waits, draws or posts user input.
for hz in [60,75,90,120] {
    let period=1/Double(hz)
    var peak=0.0,shortest=1.0,rescued=0
    for offset in 0..<12 {
        let phase=Double(offset)/12*period
        var gate=RefreshGate(hz:hz,now:0),last=0.0,fallbacks=0
        let resume=0.3166
        for i in 1...hz {
            let pulse=period*Double(i)
            let probe=pulse-period+phase
            if gate.backup(at:probe) {
                precondition(probe<resume+period)
                shortest=min(shortest,probe-last)
                peak=max(peak,probe-last)
                last=probe;fallbacks+=1
            }
            if pulse>=resume && gate.display(at:pulse) {
                shortest=min(shortest,pulse-last)
                peak=max(peak,pulse-last)
                last=pulse
            }
        }
        precondition(fallbacks>=12)
        rescued+=fallbacks
        for i in hz+1...hz*2 {
            let t=Double(i)*period
            precondition(!gate.backup(at:t-0.0005))
            precondition(gate.display(at:t))
        }
    }
    print("Gate",hz,"Hz, longest update gap in ms",peak*1000,"minimum separation",shortest*1000,"backups across 12 trials",rescued)
    precondition(peak<max(0.022,2.1*period)+period+0.00001)
    precondition(shortest>=0.58*period-0.00001)
}
precondition(RefreshGate.animationStep(0.3166,click:false,active:true)==1.0/30)
precondition(RefreshGate.animationStep(0.3166,click:true,active:true)==1.0/60)
precondition(RefreshGate.animationStep(1/120,click:false,active:true)==1.0/120)

// Run the real probe and main queue, with a simulated display callback.
// First skip only the display callbacks. In a separate trial, stall only
// this test program's main thread. No actual cursor or window is involved.
func run(block:Bool){
    let trace=FrameTrace(),begin=FrameTrace.time
    var gate=RefreshGate(hz:120,now:begin)
    trace.startProbes()
    func render(_ t:Double,trigger:Bool=false,backup:Bool=false,silence:Double=0) {
        let f=trace.begin(t,interval:0)
        f.trigger=trigger;f.backup=backup;f.signalGap=silence
        f.stepStart=t;f.stepEnd=t;f.updateEnd=t;f.drawStart=t;f.drawEnd=t
    }
    render(begin,trigger:true)
    let timer=DispatchSource.makeTimerSource(queue:.main)
    timer.schedule(deadline:.now()+gate.period,repeating:gate.period,leeway:.milliseconds(1))
    timer.setEventHandler{
        let t=FrameTrace.time,elapsed=t-begin,gap=t-gate.lastSignal
        if (block || elapsed<0.08 || elapsed>0.3966) && gate.display(at:t) {
            render(t,silence:gap)
        }else if gate.backup(at:t) {
            render(t,backup:true,silence:gap)
        }
    }
    timer.resume()
    if block {
        DispatchQueue.main.asyncAfter(deadline:.now()+0.081) { Thread.sleep(forTimeInterval:0.3166) }
    }
    RunLoop.main.run(until:Date(timeIntervalSinceNow:0.64))
    timer.cancel();trace.stopProbes()
    let s=trace.summarize()
    print(block ? "Blocked main queue":"Paused signals","max update ms",s.longTick*1000,"main wait ms",s.mainWait*1000,"background interval ms",s.clockGap*1000,"max signal interval ms",s.maxSignalGap*1000,"backup count",s.backupCount)
    if block {precondition(s.longTick>0.29 && s.mainWait>0.25)}
    else {precondition(s.backupCount>12 && s.longTick<0.12 && s.mainWait<0.10)}
}
run(block:false)
run(block:true)

// A late event after a fallback tick consumes the same physical press once.
var presses=PressHistory()
precondition(presses.recover(1,from:4.0,now:4.3166))
precondition(!presses.event(1,at:4.2466))
precondition(presses.event(2,at:4.252))
precondition(presses.event(1,at:4.400))
precondition(!presses.recover(1,from:4.399,now:4.401))
precondition(presses.recover(1,from:5,now:5.3166))
precondition(presses.event(1,at:5.47))
var gate=RefreshGate(hz:120,now:0)
precondition(gate.backup(at:0.3166))
precondition(!gate.display(at:0.317))
precondition(gate.display(at:0.325))
print("Delayed down and timer-first race passed")
