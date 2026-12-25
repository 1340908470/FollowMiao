import Foundation

// Only controls and aggregate timings cross the process boundary. The
// desktop reads the pointer itself and never waits for a reply per frame.
struct DesktopSettings: Codable, Equatable {
    let enabled: Bool
    let choices: Choices
    let excludedFrame: CGRect?
}

enum DesktopCommand: Codable {
    case configure(DesktopSettings)
    case begin(Int)
    case finish(Int)
}

struct DesktopReport: Codable {
    let text: String
    let gapStart, gapEnd: Double
    let peakWait: Double?
    let allDraws: Int
    let allDrawGap: Double?
}

enum DesktopReply: Codable {
    case ready
    case report(Int, DesktopReport)
}

// Each endpoint has one reader and one ordered writer. Neither blocks an
// AppKit run loop. EOF on the command pipe ends the desktop's lifetime.
final class DesktopPipe {
    private let input: FileHandle
    private let output: FileHandle
    private let writer=DispatchQueue(label:"FollowCat.desktop.write",qos:.userInitiated)

    init(reading input:FileHandle, writing output:FileHandle) {
        self.input=input
        self.output=output
        _ = fcntl(output.fileDescriptor,F_SETNOSIGPIPE,1)
    }

    func send<T:Encodable>(_ message:T) {
        writer.async { [output] in
            guard var bytes=try? JSONEncoder().encode(message) else{return}
            bytes.append(10)
            try? output.write(contentsOf:bytes)
        }
    }

    func close() {
        writer.async { [output] in try? output.close() }
    }

    func receive<T:Decodable>(_:T.Type, handle:@escaping (T)->Void, ended:@escaping ()->Void) {
        DispatchQueue.global(qos:.userInitiated).async { [input] in
            defer {DispatchQueue.main.async { ended() }}
            let decoder=JSONDecoder()
            var pending=Data()
            while true {
                let chunk=input.availableData
                if chunk.isEmpty {return}
                pending.append(chunk)
                while let end=pending.firstIndex(of:10) {
                    guard end-pending.startIndex<=65536,
                          let item=try? decoder.decode(T.self,from:pending[..<end]) else{return}
                    pending.removeSubrange(...end)
                    DispatchQueue.main.async {handle(item)}
                }
                if pending.count>65536 {return}
            }
        }
    }
}
