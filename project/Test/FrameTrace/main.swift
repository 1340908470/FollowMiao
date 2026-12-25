import Foundation

// Two clicks straddle a missed display callback. The first strike lands
// during the second input window. There must still be two distinct latencies.
let trace=FrameTrace()
@discardableResult func add(_ t:Double, click:Bool=false, draw:Bool=true, contact:Int=0)->FrameTrace.Frame {
    let frame=trace.begin(t,interval:0)
    frame.trigger=click
    if click {frame.eventDelay=0.002}
    frame.stepStart=t;frame.stepEnd=t+0.001;frame.updateEnd=t+0.001
    if draw {frame.drawStart=t+0.002;frame.drawEnd=t+0.004}
    frame.impact=contact != 0;frame.ticket=contact
    return frame
}
let first=add(0,click:true)
for i in 1...14 {add(Double(i)/100)}
let second=add(0.24,click:true,draw:false)
add(0.25,contact:first.number);add(0.26,contact:first.number)
for i in 27...43 {add(Double(i)/100)}
add(0.44,contact:second.number)
let r=trace.summarize()
func near(_ actual:Double,_ expected:Double){precondition(abs(actual-expected)<0.0001,"\(actual) vs \(expected)")}
near(r.gaps.last!,0.11);near(r.longTick,0.1)
near(r.firstDraw,0.014);near(r.impact,0.254)
precondition(r.missing==0 && r.skips==1 && r.slowest==1)
print(trace.report())
// An intentional quiet period must not be counted as a multi-second stall.
for i in 45...84 {add(Double(i)/100)}
add(4,click:true)
let idle=trace.summarize()
near(idle.gaps.last!,0.11);precondition(idle.missing==1)
print("Boundary, coalescing, idle and contact attribution passed")

let third=add(4.11,click:true)
add(4.21,draw:false,contact:third.number);add(4.23)
let split=trace.summarize()
precondition(split.missing==1 && split.merged==1)
print("Skipped contact and absent contact counted separately")

// The background thread wakes before the main queue, but an old ping
// is still outstanding. Both delays should be visible in the same gap.
let paused=FrameTrace()
for t in [0.0,0.08,0.3966,0.4066] {
    let f=paused.begin(t,interval:0)
    f.trigger=t==0
    f.drawStart=t+0.001;f.drawEnd=t+0.002
}
for t in [0.07,0.08,0.3966,0.4066] {paused.recordTick(t)}
paused.noteProbe(sent:0.08,received:0.400)
paused.noteProbe(sent:0.4066,received:0.407)
let both=paused.summarize()
near(both.longTick,0.3166);near(both.clockGap,0.3166);near(both.mainWait,0.32)
print("Independent background stall recorded even with a pending ping")

near(paused.peakQueueWait()!,0.32)
near(paused.peakQueueWait(from:0.38,to:0.39)!,0.32)
near(paused.peakQueueWait(from:0.4067,to:0.42)!,0.0004)
precondition(paused.peakQueueWait(from:0.401,to:0.402)==nil)
print("Window-specific main queue probe overlap passed")

let noClicks=FrameTrace()
for time in [1.0,1.01,1.02] {
    let f=noClicks.begin(time,interval:0)
    if time != 1.01 {f.drawStart=time+0.001;f.drawEnd=time+0.003}
}
precondition(noClicks.report().contains("全程更新 3 次，绘制 2 帧，最长绘制间隔 20.0 ms"))
print("Whole-session no-click draw counts passed")

precondition(noClicks.summarize().allDraws==2)
near(noClicks.summarize().allDrawGap!,0.02)
precondition(idle.allDraws>idle.draws && idle.allDrawGap!>3 && idle.gaps.last!<0.2)
print("Whole-session gaps and click gaps remain separate")
