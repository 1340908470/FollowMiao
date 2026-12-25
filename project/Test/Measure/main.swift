import AppKit
import JavaScriptCore
NSApplication.shared.setActivationPolicy(.prohibited)
let source=try ["cat","motion"].map {try String(contentsOfFile:"Source/\($0).js",encoding:.utf8)}.joined(separator:"\n")
let trace=FrameTrace()
let pet=Companion(source:source)
pet.trace=trace
let seconds=min(90,max(5,Int(CommandLine.arguments.dropFirst().first ?? "") ?? 25))
guard !NSScreen.screens.isEmpty else {print("No display");exit(1)}
// A temporary test window draws the same cat very faintly behind the
// current one. There is no cursor helper, input injection or screenshot.
pet.view.painter.js.evaluateScript("""
const paintMeasured=paintPet;
paintPet=(...a)=>{faint();paintMeasured(...a)}
""")
let faint: @convention(block) ()->Void = {NSGraphicsContext.current?.cgContext.setAlpha(0.015)}
pet.view.painter.js.setObject(faint,forKeyedSubscript:"faint" as NSString)
pet.setRunning(true)
DispatchQueue.main.asyncAfter(deadline:.now()+Double(seconds)) {
    pet.setRunning(false)
    print(trace.report(verbose:true))
    exit(0)
}
print("Ready")
fflush(stdout)
NSApp.run()
