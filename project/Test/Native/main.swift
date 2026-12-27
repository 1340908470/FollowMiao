import AppKit
import JavaScriptCore

// No event injection, screen capture or system pointer changes. Supply
// synthetic samples to the real AppKit panel, then check its own pixels.
setbuf(stdout,nil)
NSApplication.shared.setActivationPolicy(.prohibited)
let source=try ["cat","motion"].map { try String(contentsOfFile:"Source/\($0).js",encoding:.utf8) }.joined(separator:"\n")
let pet=Companion(source:source)
// Test the full set of transitions independently of the host's preferences.
pet.choices.reduce=false
let view=pet.view,js=view.painter.js
precondition(pet.panel.ignoresMouseEvents && !pet.panel.isVisible)
// The off-screen test supplies its own pointer stream and needs only
// a coordinate space when run without a WindowServer display.
let screen=NSScreen.main?.frame ?? CGRect(x:0,y:0,width:1440,height:900)
print("AppKit test screen",screen)
if CommandLine.arguments.contains("--cadence") {
    // Count draw callbacks in this app only. Do not install the dot helper.
    var stamps=[Double]()
    let rendered:@convention(block) ()->Void = {
        stamps.append(ProcessInfo.processInfo.systemUptime)
    }
    js.setObject(rendered,forKeyedSubscript:"rendered" as NSString)
    js.evaluateScript("const actualPaint=paintPet;paintPet=(...a)=>{actualPaint(...a);rendered()}")
    pet.setRunning(true)
    DispatchQueue.main.asyncAfter(deadline:.now()+0.22) {
        js.evaluateScript("if(desktop)desktop.actionFor('meow')")
    }
    DispatchQueue.main.asyncAfter(deadline:.now()+1.47) {
        pet.setRunning(false)
        let times=stamps.dropFirst(4)
        let gaps=zip(times,times.dropFirst()).map{ ($1-$0)*1000 }.sorted()
        if gaps.count<10 {print("Insufficient frames",stamps.count);exit(1)}
        let rate=Double(gaps.count)/(times.last!-times.first!)
        print("AppKit draws",times.count,"Hz",rate,"median ms",gaps[gaps.count/2],"p95 ms",gaps[gaps.count*95/100])
        exit(0)
    }
    NSApp.run()
}
let start=CGPoint(x:screen.midX+0.25,y:screen.midY+0.5)
var sample=[CGPoint]()
for i in 0..<8 {
    let a = .pi * CGFloat(i)/4
    sample.append(CGPoint(x:start.x+cos(a)*120,y:start.y+sin(a)*120))
}
// Diagonal strikes from both sides, including angles between compass points.
for angle in [19,36,54] {
    let a=CGFloat(angle) * .pi/180
    for sign:CGFloat in [-1,1] {
        sample.append(CGPoint(x:start.x+sign*sin(a)*120,y:start.y+cos(a)*120))
    }
}
for x in [screen.minX+1,screen.maxX-1] {
    for y in [screen.minY+1,screen.maxY-1] {sample.append(CGPoint(x:x,y:y))}
}
var count=0, misses=0
var time=0.0
func tick(_ p:CGPoint, down:Int, point:CGPoint) {
    time+=1.0/60.0
    precondition(pet.position(dt:1/60,now:time,p:p,frame:screen,buttons:0,trigger:down,point:point) != nil)
}
func containsPad(_ pt:CGPoint)->Bool {
    let w=Int(view.bounds.width*2),h=Int(view.bounds.height*2)
    let x=Int((pt.x-pet.panel.frame.minX)*2),y=Int((pt.y-pet.panel.frame.minY)*2)
    guard (0..<w).contains(x) && (0..<h).contains(y) else {print("outside",pet.panel.frame,pt);return false}
    let g=CGContext(data:nil,width:w,height:h,bitsPerComponent:8,bytesPerRow:w*4,space:CGColorSpace(name:CGColorSpace.sRGB)!,bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
    g.translateBy(x:0,y:CGFloat(h));g.scaleBy(x:2,y:-2)
    let old=NSGraphicsContext.current
    NSGraphicsContext.current=NSGraphicsContext(cgContext:g,flipped:true)
    view.draw(view.bounds)
    NSGraphicsContext.current=old
    let bytes=g.data!.assumingMemoryBound(to:UInt8.self)
    // CG bitmap memory starts at the top of the flipped view.
    let address=((h-y-1)*w+x)*4
    return bytes[address+3]>220 && bytes[address]<50 && bytes[address+1]<50
}
for scale in [65,100,160] {
    print("Checking strikes at scale",scale)
    pet.choices.scale=scale
    for target in sample {
        for button in 1...3 {
            for _ in 0..<65 {tick(start,down:0,point:start)}
            var checked=false
            for frame in 0..<54 {
                tick(frame==0 ? target:start,down:frame==0 ? button:0,point:target)
                if js.evaluateScript("!!desktopFrame.strike?.contact")!.toBool() {
                    if !containsPad(target) {
                        if misses<8 {print("miss",scale,button,target,pet.panel.frame,view.bounds)}
                        misses+=1
                    }
                    checked=true
                }
            }
            precondition(checked,"Missing contact at scale \(scale), target \(target), button \(button)")
            count+=1
        }
    }
}
var gripChecks=0
pet.choices.scale=100
let w=min(screen.width*0.28,310),h=min(screen.height*0.26,240)
for i in 0..<138 {
    let t=min(1.0,max(0.0,Double(i-61)/60.0))
    let pt=CGPoint(x:screen.midX+(t*2-1)*w,y:screen.midY+(t*2-1)*h)
    time+=1.0/60
    precondition(pet.position(dt:1/60,now:time,p:pt,frame:screen,buttons:(60...127).contains(i) ? 1:0,trigger:i==60 ? 1:0,point:pt) != nil)
    if (80...126).contains(i) {
        precondition(view.pose=="drag")
        if !containsPad(pt) {misses+=1}
        gripChecks+=1
    }
}
precondition(view.pose != "drag")
// Keep one desktop coordinate through alternating button presses.
// Measure the actual floating panel origin and the rendered pad, including
// the frames between two consecutive down events.
var repeated=0
for pt in sample {
    for _ in 0..<75 {tick(pt,down:0,point:pt)}
    var box=pet.panel.frame
    let aim=js.evaluateScript("[desktop.px-desktop.x,desktop.py-desktop.y]")!.toArray() as! [Double]
    // A single preparatory step is allowed only before the first
    // strike at a crowded angle. Vertical targets stay planted.
    let xOffset=abs(aim[0])*108/pet.choices.height
    let oblique=aim[1]<0 && xOffset>12 && xOffset<26
    var stepping=false
    var seen=[Int](),lastSerial = -1
    for i in 0..<144 {
        let down=i%12 == 0 && i<72 ? (i/12)%2+1 : 0
        tick(pt,down:down,point:pt)
        let adjusting=js.evaluateScript("!!desktopFrame.adjusting")!.toBool()
        if adjusting || stepping {
            precondition(oblique && seen.isEmpty && i<12, "unexpected or repeated step")
            stepping=adjusting
            box=pet.panel.frame
        } else {
            precondition(pet.panel.frame==box, "panel moved at \(pt), frame \(i), from \(box) to \(pet.panel.frame)")
        }
        if js.evaluateScript("!!desktopFrame.strike?.contact")!.toBool() {
            let serial=Int(js.evaluateScript("desktopFrame.serial")!.toInt32())
            if lastSerial != serial {
                lastSerial=serial
                seen.append(Int(js.evaluateScript("desktopFrame.strike.button")!.toInt32()))
                repeated+=1
            }
            if !containsPad(pt) {misses+=1}
        }
    }
    precondition(seen==[1,2,1,2,1,2],"Unexpected hit sequence \(seen) at \(pt)")
}
print("Stationary alternating AppKit hits:",repeated)
let extensionScreen=CGRect(x:screen.maxX,y:screen.minY,width:screen.width,height:screen.height)
for i in 0..<121 {
    let pt=CGPoint(x:screen.maxX+Double(i-60)*2,y:screen.midY)
    time+=1.0/60
    precondition(pet.position(dt:1/60,now:time,p:pt,frame:i<60 ? screen:extensionScreen,buttons:1,trigger:i==0 ? 1:0,point:pt) != nil)
    if i>40 {precondition(view.pose=="drag")}
}
print("Continuous drag across simulated adjacent screens OK")
print("Drag frames checked:",gripChecks)
print("Off-screen AppKit checks:",count,"pixel misses:",misses)
precondition(view.painter.error == nil && !pet.panel.isVisible)

// Exercise the actual trigger -> JS queue -> input number -> rendered
// pose path. No external events or visible windows are needed.
let meter=FrameTrace()
pet.trace=meter
var renderedHits=Set<Int>(),requested=Set<Int>()
for i in 0..<95 {
    let now=FrameTrace.time, f=meter.begin(now,interval:0)
    let trigger=i==24 || i==36
    if trigger {f.trigger=true;requested.insert(f.number)}
    let point=CGPoint(x:screen.midX,y:screen.midY+(i<36 ? 0:34))
    precondition(pet.position(dt:1.0/60,now:now,p:point,frame:screen,buttons:0,trigger:trigger ? 1:0,point:point) != nil)
    f.updateEnd=FrameTrace.time
    let center=CGPoint(x:pet.panel.frame.midX,y:pet.panel.frame.midY)
    _=containsPad(center)
    if f.impact {
        renderedHits.insert(f.ticket)
        let firstDraw=f.drawEnd
        _=containsPad(center)
        precondition(firstDraw>0 && f.drawEnd==firstDraw)
    }
}
precondition(requested.count==2 && renderedHits==requested)
precondition(meter.summarize().missing==0)
print("AppKit click-to-draw tracking and duplicate draw attribution passed")
var foreground=true
var foregroundChecks=0
pet.playgroundActive={foregroundChecks+=1;return foreground}
pet.excludedFrame=CGRect(x:-240,y:20,width:100,height:150)
let overlap=CGPoint(x:-220,y:50)
precondition(!pet.insidePlayground(.zero) && foregroundChecks==0)
precondition(pet.insidePlayground(overlap))
foreground=false
precondition(!pet.insidePlayground(overlap))
foreground=true
pet.excludedFrame=nil
precondition(!pet.insidePlayground(overlap) && foregroundChecks==2)
print("Active, stale and dismissed playground exclusions passed")
pet.trace=nil

// Synthetic system visibility and player cursors. Never hide the tester's
// actual pointer, change the login session or order the test panel front.
func cursorImage(_ size:Int,ink:Bool)->NSImage {
    let canvas=CGContext(data:nil,width:size,height:size,bitsPerComponent:8,bytesPerRow:size*4,
                         space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
    canvas.clear(CGRect(x:0,y:0,width:size,height:size))
    if ink {
        canvas.setFillColor(red:1,green:0.75,blue:0,alpha:1)
        canvas.fill(CGRect(x:0,y:0,width:1,height:1))
    }
    return NSImage(cgImage:canvas.makeImage()!,size:NSSize(width:size,height:size))
}
let transparent=cursorImage(32,ink:false), gold=cursorImage(32,ink:true)
precondition(!PointerVisibility.visibleImage(cursorImage(1,ink:false)))
precondition(PointerVisibility.visibleImage(cursorImage(1,ink:true)))
precondition(PointerVisibility.visibleImage(nil))
var detector=PointerVisibility()
precondition(detector.sample(at:1,shown:true){gold})
precondition(!detector.sample(at:1.01,shown:false){fatalError("No image needed while hidden")})
precondition(detector.sample(at:1.02,shown:true){gold})
precondition(!detector.sample(at:1.15,shown:true){transparent})
precondition(detector.sample(at:1.21,shown:true){gold})
let idlePoint=CGPoint(x:screen.minX+80,y:screen.minY+90)
for _ in 0..<1200 {
    time+=1.0/60
    precondition(pet.position(dt:1/60,now:time,p:idlePoint,frame:screen,buttons:0,trigger:0,point:idlePoint) != nil)
}
precondition(pet.visibleButtons(0,shown:false,now:time)==nil)
precondition(view.pose.isEmpty && !pet.panel.isVisible && view.pendingFrame==nil)
precondition(pet.visibleButtons(1,shown:false,now:time+8)==nil)
precondition(pet.visibleButtons(1,shown:true,now:time+10)==0)
precondition(pet.visibleButtons(1,shown:true,now:time+10.1)==0)
let resumed=CGPoint(x:screen.maxX-75,y:screen.maxY-85)
precondition(pet.position(dt:1/60,now:time+10.1,p:resumed,frame:screen,buttons:0,trigger:0,point:resumed) != nil)
precondition(abs(pet.panel.frame.midX-resumed.x)<56 && abs(pet.panel.frame.midY-resumed.y)<56)
precondition(!view.pose.isEmpty && view.pose != "sleep" && view.pose != "drag")
precondition(pet.visibleButtons(0,shown:true,now:time+10.2)==0)
precondition(pet.visibleButtons(1,shown:true,now:time+10.3)==1)
print("System-hidden and transparent cursors, idle panel, fresh position and held-button recovery OK")
exit(misses==0 ? 0:1)
