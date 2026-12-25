import AppKit

// Supply a fixed pointer to the production motion and drawing path. No
// system monitor, cursor change, visible panel or other app is involved.
NSApplication.shared.setActivationPolicy(.prohibited)
let source=try ["cat","motion"].map {try String(contentsOfFile:"Source/\($0).js",encoding:.utf8)}.joined(separator:"\n")
let point=CGPoint(x:650,y:500)
var choices=Choices()
choices.reduce=false
let settings=DesktopSettings(enabled:false,choices:choices,excludedFrame:CGRect(x:-240,y:20,width:100,height:150))

func waitFor(_ seconds:Double=6, _ done:()->Bool) {
    let end=FrameTrace.time+seconds
    while !done() && FrameTrace.time<end {RunLoop.main.run(until:Date(timeIntervalSinceNow:0.005))}
    precondition(done(),"Test timed out")
}

enum Evidence:Codable {
    case down
    case result([Double],Double,Double)
}

func animate(_ notify:@escaping (Evidence)->Void) {
    var report:DesktopReport?
    let session=DesktopSession(source:source) {
        if case .report(let id,let result)=$0 {precondition(id==6);report=result}
    }
    session.receive(.configure(settings))
    let pet=session.pet
    precondition(pet.excludedFrame==settings.excludedFrame && pet.choices==choices)
    session.receive(.begin(6))
    session.receive(.finish(5))
    let trace=pet.trace!,screen=CGRect(x:0,y:0,width:1440,height:900)
    let g=CGContext(data:nil,width:256,height:256,bitsPerComponent:8,bytesPerRow:1024,
        space:CGColorSpace(name:CGColorSpace.sRGB)!,bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
    g.translateBy(x:0,y:256);g.scaleBy(x:2,y:-2)
    let context=NSGraphicsContext(cgContext:g,flipped:true)
    var last=FrameTrace.time,downAt=0.0
    var draws=[Double](),landed=0.0, ticket=0
    let timer=Timer(timeInterval:1/120,repeats:true) { timer in
        let now=FrameTrace.time,click=trace.frames.count==22
        let f=trace.begin(now,interval:0)
        if click {f.trigger=true;downAt=now;ticket=f.number}
        let dt=RefreshGate.animationStep(now-last,click:click,active:true)
        last=now
        precondition(pet.position(dt:dt,now:now,p:point,frame:screen,buttons:0,trigger:click ? 1:0,point:point) != nil)
        f.updateEnd=FrameTrace.time
        let old=NSGraphicsContext.current
        NSGraphicsContext.current=context
        pet.view.draw(pet.view.bounds)
        NSGraphicsContext.current=old
        if downAt>0 {
            precondition(f.drawEnd>=now)
            draws.append(f.drawEnd)
            if f.impact && f.ticket==ticket && landed==0 {landed=f.drawEnd}
        }
        if click {notify(.down)}
        if downAt>0 && now-downAt>0.58 {
            timer.invalidate()
            session.receive(.finish(6))
            precondition(pet.trace==nil && !pet.panel.isVisible && pet.view.painter.error==nil)
            precondition(report != nil && trace.summarize().missing==0)
            precondition(landed>=downAt)
            precondition(trace.frames.filter{$0.start>=downAt}.map{$0.drawEnd}==draws)
            notify(.result(draws,landed-downAt,landed))
        }
    }
    RunLoop.main.add(timer,forMode:.common)
}

if CommandLine.arguments.dropFirst().first=="--simulate" {
    let control=DesktopPipe(reading:.standardInput,writing:.standardOutput)
    control.receive(DesktopCommand.self,handle:{ command in
        guard case .begin(6)=command else{exit(1)}
        animate {control.send($0)}
    },ended:{exit(0)})
    NSApp.run()
    exit(0)
}

func compare(separate:Bool) throws {
    var t0=0.0,t1=0.0,finished=false
    let ui=FrameTrace()
    ui.startProbes()
    func observe(_ event:Evidence) {
        switch event {
        case .down:
            t0=FrameTrace.time
            Thread.sleep(forTimeInterval:0.2)
            t1=FrameTrace.time
        case .result(let times,let latency,let hit):
            ui.stopProbes()
            let during=times.filter{(t0...t1).contains($0)}.count
            let gap=zip(times,times.dropFirst()).map{$1-$0}.max()!
            let wait=ui.peakQueueWait(from:t0,to:t1) ?? 0
            print(String(format:"%@ | blocked %.1f ms | UI queue wait %.1f ms | draws while blocked %d | longest draw gap %.1f ms | contact %.1f ms",
                separate ? "separate":"shared",1000*(t1-t0),1000*wait,during,1000*gap,1000*latency))
            precondition(wait>0.15)
            if separate {
                precondition(during>=10 && gap<0.09 && (t0...t1).contains(hit))
            } else {
                precondition(during==0 && gap>=0.19 && hit>t1)
            }
            finished=true
        }
    }
    if separate {
        let process=Process(),input=Pipe(),output=Pipe()
        process.executableURL=Bundle.main.executableURL!
        process.arguments=["--simulate"]
        process.standardInput=input;process.standardOutput=output
        try process.run()
        try? input.fileHandleForReading.close()
        try? output.fileHandleForWriting.close()
        let channel=DesktopPipe(reading:output.fileHandleForReading,writing:input.fileHandleForWriting)
        channel.receive(Evidence.self,handle:observe,ended:{})
        channel.send(DesktopCommand.begin(6))
        waitFor {finished}
        channel.close()
        waitFor {!process.isRunning}
        precondition(process.terminationStatus==0)
    } else {
        animate(observe)
        waitFor {finished}
    }
}

func checkClient(helper:URL,independent:Bool,automatic:Bool=false) {
    let client=DesktopClient(helper:helper,fallbackSource:{source})
    client.update(settings)
    waitFor {client.ready}
    precondition(client.independent==independent)
    var results=[String]()
    let start=FrameTrace.time
    client.begin {results.append($0)}
    if !automatic {client.finish()}
    waitFor(automatic ? 23:5) {!client.recording}
    precondition(results.count==1 && results[0].contains("没有收到桌面点击"))
    precondition(results[0].contains(independent ? "独立桌面进程":"兼容模式"))
    if automatic {precondition(FrameTrace.time-start>19.8)}
    client.shutdown()
    print(helper.lastPathComponent,independent ? "independent":"fallback",automatic ? "automatic 20 s":"manual", "OK")
}

// Use the exact helper in the app bundle. The default run never enables
// the overlay. Only the explicit --panel run shows it for about one second.
func checkLifetime(_ executable:URL,showPanel:Bool) throws {
    let process=Process(),input=Pipe(),output=Pipe()
    process.executableURL=executable
    process.standardInput=input
    process.standardOutput=output
    try process.run()
    try? input.fileHandleForReading.close()
    try? output.fileHandleForWriting.close()
    let channel=DesktopPipe(reading:output.fileHandleForReading,writing:input.fileHandleForWriting)
    var ready=false,ended=false,report:DesktopReport?
    channel.receive(DesktopReply.self,handle:{ reply in
        switch reply {
        case .ready: ready=true
        case .report(let id,let result): precondition(id==82);report=result
        }
    },ended:{ended=true})
    waitFor {ready}
    let state=DesktopSettings(enabled:showPanel,choices:choices,excludedFrame:nil)
    channel.send(DesktopCommand.configure(state))
    if showPanel {
        RunLoop.main.run(until:Date(timeIntervalSinceNow:0.25))
        let parent=FrameTrace()
        parent.startProbes()
        channel.send(DesktopCommand.begin(82))
        RunLoop.main.run(until:Date(timeIntervalSinceNow:0.20))
        Thread.sleep(forTimeInterval:0.20)
        RunLoop.main.run(until:Date(timeIntervalSinceNow:0.30))
        channel.send(DesktopCommand.finish(82))
        waitFor {report != nil}
        parent.stopProbes()
        print(report!.text)
        let wait=parent.peakQueueWait() ?? 0
        print(String(format:"Actual helper, host main wait %.1f ms, desktop main wait %.1f ms",
                     1000*wait,1000*(report!.peakWait ?? -1)))
        // Evaluate the entire run, even if a click arrived. Never match
        // human-readable messages about skipped or coalesced frames.
        guard let result=report,let desktopWait=result.peakWait,let gap=result.allDrawGap else {
            fatalError("Missing desktop coverage")
        }
        print(String(format:"Whole run: %d draws, longest gap %.1f ms",result.allDraws,gap*1000))
        precondition(wait>0.15 && desktopWait<0.1 && result.allDraws>=15 && gap<0.1)
    }
    // Disconnect while a new trace is active. There is no quit command.
    channel.send(DesktopCommand.begin(83))
    channel.close()
    waitFor {ended && !process.isRunning}
    precondition(process.terminationStatus==0)
    print("EOF during trace, helper exited normally")
}

setbuf(stdout,nil)
let worker=URL(fileURLWithPath:CommandLine.arguments[1]).standardizedFileURL
precondition(FileManager.default.isExecutableFile(atPath:worker.path),"Build the app first")
if CommandLine.arguments.contains("--panel") {
    try checkLifetime(worker,showPanel:true)
    exit(0)
}
try checkLifetime(worker,showPanel:false)
try compare(separate:false)
for _ in 0..<3 {try compare(separate:true)}
checkClient(helper:worker,independent:true)
checkClient(helper:worker.appendingPathExtension("missing"),independent:false)
checkClient(helper:URL(fileURLWithPath:"/usr/bin/false"),independent:false)
if CommandLine.arguments.contains("--deadline") {checkClient(helper:worker,independent:true,automatic:true)}
print("Isolation and desktop client checks passed")
