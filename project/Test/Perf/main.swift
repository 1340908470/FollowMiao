import AppKit
import JavaScriptCore
import QuartzCore
NSApplication.shared.setActivationPolicy(.prohibited)
let source=try ["cat","motion"].map {try String(contentsOfFile:"Source/\($0).js",encoding:.utf8)}.joined(separator:"\n")
let pet=Companion(source:source),v=pet.view
let f=CGRect(x:0,y:0,width:1512,height:982)
let context=CGContext(data:nil,width:192,height:192,bitsPerComponent:8,bytesPerRow:768,space:CGColorSpace(name:CGColorSpace.sRGB)!,bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
context.translateBy(x:0,y:192);context.scaleBy(x:2,y:-2)
NSGraphicsContext.current=NSGraphicsContext(cgContext:context,flipped:true)
let p=CGPoint(x:201,y:510)
var now=0.0,stats = [String:[Double]]()
for i in 0..<2400 {
 autoreleasepool {
  let j=i%120
  let target=CGPoint(x:p.x,y:p.y+CGFloat(i/120%4)*42)
  let down=j==25,held=j>=25 && j<25+(i/120%2==0 ? 6:35)
  let t=CACurrentMediaTime()
  now+=1/120
  let idle=pet.position(dt:1/120,now:now,p:target,frame:f,buttons:held ? 1:0,trigger:down ? 1:0,point:target)
  let u=CACurrentMediaTime()
  v.draw(v.bounds)
  let t1=CACurrentMediaTime()
  precondition(idle != nil && v.painter.error==nil)
  if i>100 {
    let label=j<25 ? "move":j<85 ? "click":"still"
    stats[label+" step",default:[]].append((u-t)*1000)
    stats[label+" draw",default:[]].append((t1-u)*1000)
    stats["sum",default:[]].append((t1-t)*1000)
  }
 }
}
for key in stats.keys.sorted(){
 let s=stats[key]!.sorted(),n=s.count
 print(key,String(format:"median %.3f p95 %.3f p99 %.3f max %.3f >8ms %d",s[n/2],s[n*95/100],s[n*99/100],s.last!,s.filter{$0>8}.count))
}
