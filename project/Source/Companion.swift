import AppKit
import QuartzCore
import JavaScriptCore

struct Choices: Codable, Equatable {
    var coat = 0
    var scale = 100
    var rate = 100
    var prints = false
    var reduce = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
    var valid: Bool { (0...3).contains(coat) && (65...160).contains(scale) && (50...160).contains(rate) }
    var height: Double { Double(scale) * 0.56 }
}

final class PetView: NSView {
    var painter: Painter!
    var size: Double = 56
    // AppKit may redraw the same pose more than once without a new
    // update. Keep the first render time tied to that pose.
    var pendingFrame: FrameTrace.Frame?
    var pose = ""
    var center = CGPoint.zero
    override var isFlipped: Bool {true}
    override var isOpaque: Bool {false}
    override func draw(_ dirtyRect: NSRect) {
        guard let g = NSGraphicsContext.current?.cgContext, !pose.isEmpty else { return }
        let timing=pendingFrame
        pendingFrame=nil
        timing?.drawStart=FrameTrace.time
        defer { timing?.drawEnd=FrameTrace.time }
        g.clear(bounds)
        painter.render(g) {
            g.beginTransparencyLayer(auxiliaryInfo: nil)
            painter.js.objectForKeyedSubscript("paintPet")?.call(withArguments:[center.x,center.y,size/108])
            g.endTransparencyLayer()
        }
    }
}

// Only the display link drives a healthy active window. This independent
// timer never renders on a background thread and never replays missed ticks.
struct RefreshGate {
    let period:Double
    private(set) var lastSignal:Double
    private var lastBackup:Double?
    init(hz:Int,now:Double){
        period=1.0/Double(min(120,max(60,hz)))
        lastSignal=now
    }
    mutating func display(at now:Double)->Bool {
        lastSignal=now
        if let backup=lastBackup,now-backup<period*0.58 {return false}
        lastBackup=nil
        return true
    }
    mutating func backup(at now:Double)->Bool {
        guard now-lastSignal>=max(0.022,period*2.1),
              lastBackup.map({now-$0>=period*0.72}) ?? true else{return false}
        lastBackup=now
        return true
    }
    static func animationStep(_ dt:Double,click:Bool,active:Bool)->Double {
        // Don't age a new strike by time spent waiting before mouse-down.
        if click {return min(dt,1/60)}
        // When the main queue itself resumes after a stall, show the next
        // pose instead of advancing a tenth of a second in a single draw.
        return active ? min(dt,1/30) : dt
    }
}

// A delayed mouseDown can be delivered after polling already recovered
// the same press. Reconcile by button and source time, never by position.
struct PressHistory {
    private var recent=Array(repeating:-Double.infinity,count:4)
    private var recovered=[Int:ClosedRange<Double>]()
    mutating func event(_ button:Int,at t:Double)->Bool {
        guard (1...3).contains(button) else{return false}
        if let span=recovered[button],span.contains(t) {
            recovered[button]=nil
            return false
        }
        if let span=recovered[button],t>span.upperBound {recovered[button]=nil}
        guard abs(t-recent[button])>0.025 else{return false}
        recent[button]=max(recent[button],t)
        return true
    }
    mutating func recover(_ button:Int,from prior:Double,now:Double)->Bool {
        guard (1...3).contains(button),now-recent[button]>0.055 else{return false}
        recent[button]=now
        recovered[button]=(prior-0.003)...now
        return true
    }
}
// Some players hide the system cursor. Others leave it enabled but give it
// a completely transparent image. Neither case requires reading the screen.
struct PointerVisibility {
    private typealias Query = @convention(c) () -> UInt32
    // This Quartz query isn't exposed by recent SDKs. If the system no
    // longer exports it, the cursor image test still works independently.
    private static let query:Query? = {
        guard let handle=dlopen(nil,RTLD_LAZY) else {return nil}
        defer {dlclose(handle)}
        guard let symbol=dlsym(handle,"CGCursorIsVisible") else {return nil}
        return unsafeBitCast(symbol,to:Query.self)
    }()
    private var nextImageCheck=0.0
    private var hasPixels=true

    static func visibleImage(_ image:NSImage?)->Bool {
        guard let image else {return true}
        guard let cg=image.cgImage(forProposedRect:nil,context:nil,hints:nil) else {
            return image.size.width>1 || image.size.height>1
        }
        let w=cg.width,h=cg.height
        guard w>0,h>0,w<=512,h<=512 else {return true}
        var rgba=[UInt8](repeating:0,count:w*h*4)
        return rgba.withUnsafeMutableBytes { bytes -> Bool in
            guard let canvas=CGContext(data:bytes.baseAddress,width:w,height:h,bitsPerComponent:8,
                bytesPerRow:w*4,space:CGColorSpaceCreateDeviceRGB(),
                bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue) else {return true}
            canvas.draw(cg,in:CGRect(x:0,y:0,width:w,height:h))
            return stride(from:3,to:bytes.count,by:4).contains(where:{bytes[$0] != 0})
        }
    }

    mutating func check(at now:Double)->Bool {
        sample(at:now,shown:(Self.query?() ?? 1) != 0){NSCursor.currentSystem?.image}
    }
    mutating func sample(at now:Double,shown:Bool,image:()->NSImage?)->Bool {
        guard shown else {nextImageCheck=0;return false}
        if now>=nextImageCheck {
            hasPixels=Self.visibleImage(image())
            nextImageCheck=now+(hasPixels ? 0.08 : 0.04)
        }
        return hasPixels
    }
}

final class Companion {
    let panel: NSPanel
    let view = PetView()
    var choices = Choices()
    var excludedFrame: CGRect?
    var playgroundActive: ()->Bool = {true}
    func insidePlayground(_ point:CGPoint)->Bool {
        // Short circuit before querying app state on the normal desktop path.
        excludedFrame?.contains(point)==true && playgroundActive()
    }
    private var timer: Timer?
    private var events: Any?
    private var last = ProcessInfo.processInfo.systemUptime
    private var lastMove = 0.0
    private var lastPosition = CGPoint.zero
    private var activeScreen: CGRect?
    private var clicks:[(button:Int,location:CGPoint,time:Double)]=[]
    var trace:FrameTrace? {
        didSet {
            view.pendingFrame=nil
            oldValue?.stopProbes()
            trace?.startProbes()
        }
    }
    private var history=PressHistory()
    private var pressed=0
    private var visibility=PointerVisibility()
    private var cursorHidden=false
    private var ignoreUntilUp=0
    private var acceptClicksFrom=0.0
    private var display: AnyObject?
    private var backupTimer: DispatchSourceTimer?
    private var gate:RefreshGate?
    private var generation=0
    private var syncFrame: CGRect?
    private var interval=0.0
    private var motion: JSValue
    private var reset: JSValue

    init(source: String) {
        let art=Painter(source)
        view.painter=art
        motion=art.js.objectForKeyedSubscript("advance")
        reset=art.js.objectForKeyedSubscript("resetPet")
        panel=NSPanel(contentRect:CGRect(x:0,y:0,width:96,height:96),
                      styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
        panel.backgroundColor = .clear
        panel.isOpaque=false
        panel.hasShadow=false
        panel.ignoresMouseEvents=true
        panel.hidesOnDeactivate=false
        panel.level = .floating
        panel.animationBehavior = .none
        panel.isExcludedFromWindowsMenu=true
        panel.collectionBehavior=[.canJoinAllSpaces,.stationary,.fullScreenAuxiliary,.ignoresCycle]
        panel.contentView=view
        panel.setAccessibilityElement(false)
    }
    func setRunning(_ on: Bool) {
        guard (timer != nil || display != nil) != on else { return }
        if on {
            // Observe button presses. No scroll gestures, keyboard,
            // event taps, accessibility control or screen capture.
            events=NSEvent.addGlobalMonitorForEvents(matching:[.leftMouseDown,.rightMouseDown,.otherMouseDown]) { [weak self] e in
                guard let self,e.buttonNumber<3,!self.cursorHidden,e.timestamp>=self.acceptClicksFrom else {return}
                // Keep the physical down location through the next display tick.
                let p=e.window?.convertPoint(toScreen:e.locationInWindow) ?? e.locationInWindow
                // A monitor in a separate process also sees clicks intended
                // for the playground. Use the original down location, even
                // if the pointer leaves the window before the next tick.
                if self.insidePlayground(p) {
                    self.pressed |= 1 << e.buttonNumber
                    return
                }
                let queued = self.clicks.count<32 && self.history.event(e.buttonNumber+1,at:e.timestamp)
                if queued {
                    self.clicks.append((e.buttonNumber+1,p,e.timestamp))
                }
                // A sleeping cat is polled at 18 or 30 Hz. Start the strike
                // now, then let the regular display link take over.
                if queued && self.interval >= 1.0/30 && self.timer != nil { self.update() }
            }
            history=PressHistory()
            visibility=PointerVisibility()
            cursorHidden=false
            ignoreUntilUp=0
            pressed=NSEvent.pressedMouseButtons
            last=ProcessInfo.processInfo.systemUptime
            acceptClicksFrom=last
            schedule(1/60)
        } else {
            if let events {NSEvent.removeMonitor(events)}
            events=nil; stopSync();timer?.invalidate();timer=nil;interval=0
            hide()
        }
    }
    private func stopSync() {
        if #available(macOS 14.0, *) { (display as? CADisplayLink)?.invalidate() }
        generation &+= 1
        backupTimer?.cancel()
        backupTimer=nil;gate=nil
        display=nil;syncFrame=nil
    }
    @objc private func refreshScreen(){
        let now=FrameTrace.time
        guard let prior=gate?.lastSignal,gate?.display(at:now)==true else{return}
        update(signalGap:now-prior)
    }
    private func startBackup(hz:Int){
        let state=RefreshGate(hz:hz,now:FrameTrace.time)
        gate=state
        let current=generation
        let timer=DispatchSource.makeTimerSource(queue:.main)
        timer.schedule(deadline:.now()+state.period,repeating:state.period,leeway:.milliseconds(1))
        timer.setEventHandler{[weak self] in
            guard let self,self.generation==current, self.display != nil else{return}
            let now=FrameTrace.time
            guard self.gate?.backup(at:now)==true,let last=self.gate?.lastSignal else{return}
            self.update(backup:true,signalGap:now-last)
        }
        backupTimer=timer
        timer.resume()
    }
    private func animate(on screen:NSScreen) {
        if #available(macOS 14.0, *) {
            if display != nil && syncFrame==screen.frame {return}
            stopSync();timer?.invalidate();timer=nil;interval=0
            let link=screen.displayLink(target:self,selector:#selector(refreshScreen))
            let hz=Float(max(60,min(120,screen.maximumFramesPerSecond)))
            link.preferredFrameRateRange=CAFrameRateRange(minimum:60,maximum:hz,preferred:hz)
            link.add(to:.main,forMode:.common)
            display=link;syncFrame=screen.frame
            startBackup(hz:Int(hz))
        } else {schedule(1/60)}
    }
    private func schedule(_ seconds: Double) {
        if display != nil {stopSync()}
        if seconds==interval {return}
        interval=seconds;timer?.invalidate()
        let t=Timer(timeInterval:seconds,repeats:true){[weak self] _ in self?.update()}
        t.tolerance=seconds * 0.1
        RunLoop.main.add(t,forMode:.common);timer=t
    }
    private func hide() {
        if panel.isVisible { panel.orderOut(nil) }
        activeScreen=nil;clicks.removeAll();view.pendingFrame=nil
    }
    // A hidden interval ends the previous gesture. A button held in a
    // game must not turn into a strike or drag when the menu reappears.
    func visibleButtons(_ buttons:Int,shown:Bool,now:Double)->Int? {
        guard shown else {
            if !cursorHidden {
                cursorHidden=true
                hide()
                view.pose=""
                history=PressHistory()
            }
            return nil
        }
        if cursorHidden {
            cursorHidden=false
            acceptClicksFrom=now
            ignoreUntilUp=buttons
            pressed=0
            panel.alphaValue=1
        }
        ignoreUntilUp &= buttons
        return buttons & ~ignoreUntilUp
    }
    private func update(backup:Bool=false,signalGap:Double=0){
        let now=ProcessInfo.processInfo.systemUptime, dt=now-last
        last=now
        let timing=trace?.begin(now,interval:interval)
        timing?.backup=backup
        timing?.signalGap=signalGap
        defer {timing?.updateEnd=FrameTrace.time}
        let shown=visibility.check(at:now)
        guard let buttons=visibleButtons(NSEvent.pressedMouseButtons,shown:shown,now:now) else {
            schedule(1/25);return
        }
        let p=NSEvent.mouseLocation
        let down=buttons & ~pressed
        pressed=buttons
        if insidePlayground(p) {
            hide();schedule(1/24);return
        }
        guard let screen=NSScreen.screens.first(where:{$0.frame.contains(p)}) else {hide();schedule(1/24);return}
        let frame=screen.frame
        var trigger=0, point=p
        if !clicks.isEmpty {
            let click=clicks.removeFirst()
            trigger=click.button;point=click.location
            timing?.eventDelay=max(0,now-click.time)
        }else if down & 7 != 0 {
            let button=down & 1 != 0 ? 1 : down & 2 != 0 ? 2:3
            if history.recover(button,from:now-dt,now:now){trigger=button}
        }
        timing?.moved = p != lastPosition
        timing?.trigger = trigger != 0
        timing?.held = (buttons & 1) != 0
        timing?.hz = screen.maximumFramesPerSecond
        let delta=RefreshGate.animationStep(dt,click:trigger != 0,active:interval<1.0/30)
        guard let idle=position(dt:delta,now:now,p:p,frame:frame,buttons:buttons,trigger:trigger,point:point) else {
            hide();schedule(1/24);return
        }
        if !panel.isVisible {panel.orderFrontRegardless()}
        if idle<1.5 {animate(on:screen)}
        else {schedule(idle<12.8 ? 1/30 : 1/18)}
    }
    // This path is exercised by the off-screen AppKit test without ordering
    // the panel front or posting mouse events to another application.
    func position(dt:Double, now:Double, p:CGPoint, frame:CGRect, buttons:Int, trigger:Int, point:CGPoint) -> Double? {
        let d=choices.height
        let changed=activeScreen != frame
        // All screens share one coordinate space. Preserve the existing
        // stance, velocity and button state across a display boundary.
        if activeScreen == nil {
            let startX = p.x+(p.x>frame.midX ? -1:1)*d*0.33
            let startY = p.y+(p.y>frame.midY ? -1:1)*d*0.29
            reset.call(withArguments:[startX,-startY])
        }
        activeScreen=frame
        let moved=p != lastPosition || changed || trigger != 0
        if moved {lastMove=now;lastPosition=p}
        let bounds=[frame.minX,-frame.maxY,frame.maxX,-frame.minY]
        let timing=trace?.frames.last
        timing?.stepStart=FrameTrace.time
        let args:[Any]=[dt,p.x,-p.y,bounds,trigger,point.x,-point.y,d,Double(choices.rate)/100,choices.reduce,choices.coat,(buttons & 1) != 0,timing != nil,trigger != 0 ? timing?.number ?? 0 : 0]
        guard let r=motion.call(withArguments:args),r.isArray else {return nil}
        let x=r.atIndex(0).toDouble(),y = -r.atIndex(1).toDouble(),pose=r.atIndex(2).toString() ?? ""
        guard x.isFinite,y.isFinite else {return nil}
        if let timing {
            timing.stepEnd=FrameTrace.time
            timing.id=pose
            timing.phase=r.atIndex(5).toDouble()
            timing.impact=r.atIndex(6).toBool()
            timing.queued=Int(r.atIndex(7).toInt32())
            timing.still=r.atIndex(8).toBool()
            timing.ticket=Int(r.atIndex(9).toInt32())
        }
        let half=ceil(d * 0.78+4)
        let box=CGRect(x:(x-half).rounded(),y:(y-half).rounded(),width:2*half,height:2*half)
        if panel.frame != box {panel.setFrame(box,display:false)}
        view.center=CGPoint(x:x-panel.frame.minX,y:panel.frame.maxY-y)
        let idle=now-lastMove
        // Keep the target readable while dragging or reading at a standstill.
        let opacity:CGFloat = pose=="drag" && idle<0.1 ? 0.78 : (idle>12.3 ? 0.70 : 1)
        let delta=(opacity-panel.alphaValue)*(1-exp(-18*dt))
        if abs(delta)>0.001 {panel.alphaValue+=delta}
        // Draw the through-motion on every refresh, including the follow-
        // through after the pointer has come to rest.
        view.pose=pose;view.size=d;view.pendingFrame=timing;view.needsDisplay=true
        let moving=r.atIndex(4).toBool()
        return moving ? 0 : idle
    }
}
