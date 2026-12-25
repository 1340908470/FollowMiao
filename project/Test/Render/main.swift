import AppKit
import JavaScriptCore

// Exercise the same JSContext and Core Graphics path as the desktop app.
// No screen capture, native cursor changes or synthetic user events.
final class Renderer {
    let painter: Painter
    let draw: JSValue
    let bitmap: CGContext
    var samples = [Double]()
    init(_ path: String) throws {
        let js = try String(contentsOfFile: path, encoding: .utf8)
        let p = Painter(js)
        painter = p
        draw = p.js.evaluateScript("""
          (function(i){
            const clip=clips[i%clips.length];
            cat(cg,{id:clip.id,dir:Math.floor(i/clips.length)%8,coat:i%4,
                    x:80,y:80,unit:1,t:(Math.floor(i/120)%12)/12});
          })
          """)!
        bitmap = CGContext(data:nil,width:160,height:160,bitsPerComponent:8,bytesPerRow:640,
                           space:CGColorSpace(name:CGColorSpace.sRGB)!,
                           bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
        bitmap.translateBy(x:0,y:160)
        bitmap.scaleBy(x:1,y:-1)
    }
    func frame(_ i: Int, measure: Bool) {
        bitmap.clear(CGRect(x:0,y:0,width:160,height:160))
        let start = DispatchTime.now().uptimeNanoseconds
        painter.render(bitmap) { _ = draw.call(withArguments:[i]) }
        bitmap.flush()
        let elapsed = DispatchTime.now().uptimeNanoseconds - start
        precondition(painter.error == nil)
        if measure { samples.append(Double(elapsed)/1e6) }
    }
    func report(_ label: String) {
        let values = samples.sorted()
        print(label, "offscreen frames", values.count, "median ms", values[values.count/2],
              "p95 ms", values[values.count*95/100])
    }
}
let current = try Renderer("Source/cat.js")
if CommandLine.arguments.count == 2 {
    let baseline = try Renderer(CommandLine.arguments[1])
    for i in 0..<1680 {
        autoreleasepool {
            let first = i%2 == 0 ? baseline : current
            let second = i%2 == 0 ? current : baseline
            first.frame(i, measure:i>=240)
            second.frame(i, measure:i>=240)
            precondition(memcmp(first.bitmap.data!,second.bitmap.data!,640*160)==0,"Different pixels at frame \(i)")
        }
    }
    baseline.report("Baseline")
} else {
    for i in 0..<1680 { autoreleasepool { current.frame(i,measure:i>=240) } }
}
current.report("Current")
