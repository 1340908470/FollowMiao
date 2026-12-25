import AppKit

/// A dedicated process holds the previous arrow in memory. Only the open
/// pipe keeps its override alive, so even a forced quit closes the lease.
final class Dot {
    private var worker: Process?
    private var input: Pipe?
    private var output: Pipe?
    private(set) var active=false
    private(set) var recoveryFailed=false
    func start()->Bool {
        if active {return true}
        recoveryFailed=false
        guard let root=Bundle.main.bundleURL as URL? else {return false}
        let task=Process(),pipe=Pipe(),result=Pipe()
        task.executableURL=root.appendingPathComponent("Contents/Helpers/DotPointer")
        task.standardInput=pipe
        task.standardOutput=result
        do {try task.run()} catch {return false}
        try? result.fileHandleForWriting.close()
        try? pipe.fileHandleForReading.close()
        let reply=String(decoding:result.fileHandleForReading.availableData,as:UTF8.self)
        guard reply=="ready\n" else {
            recoveryFailed=(reply=="failed\n")
            try? pipe.fileHandleForWriting.close()
            return false
        }
        worker=task;input=pipe;output=result;active=true
        return true
    }
    @discardableResult func stop()->Bool {
        guard let worker,let input,let output else {return true}
        try? input.fileHandleForWriting.close()
        let reply=String(decoding:output.fileHandleForReading.readDataToEndOfFile(),as:UTF8.self)
        worker.waitUntilExit()
        self.worker=nil;self.input=nil;self.output=nil;active=false
        return reply=="restored\n" || reply=="changed\n"
    }
}
