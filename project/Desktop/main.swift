import AppKit

let app=NSApplication.shared
app.setActivationPolicy(.prohibited)
let resources=Bundle.main.executableURL!
    .deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("Resources")
let source=try ["cat","motion"].map {
    try String(contentsOf:resources.appendingPathComponent($0+".js"),encoding:.utf8)
}.joined(separator:"\n")
let pipe=DesktopPipe(reading:.standardInput,writing:.standardOutput)
let session=DesktopSession(source:source) {pipe.send($0)}
// Do not wait for a delayed windowDidResignKey from a stalled parent.
// The foreground state is read in this process only for points in the panel.
let parent=NSRunningApplication(processIdentifier:getppid())
session.pet.playgroundActive={parent?.isActive == true}
pipe.receive(DesktopCommand.self,handle:session.receive) {
    session.stop()
    exit(0)
}
DispatchQueue.main.async {pipe.send(DesktopReply.ready)}
app.run()
