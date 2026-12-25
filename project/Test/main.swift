import Foundation
import AppKit
import ImageIO
import UniformTypeIdentifiers
let source = try String(contentsOfFile:"Source/cat.js", encoding:.utf8)
let art = Painter(source)
let dest=CommandLine.arguments[1]
func bitmap(_ w: Int,_ h: Int,_ render:(CGContext)->Void) -> CGImage {
    let ctx = CGContext(data:nil,width:w,height:h,bitsPerComponent:8,bytesPerRow:0,space:CGColorSpace(name:CGColorSpace.sRGB)!,bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.translateBy(x:0,y:CGFloat(h));ctx.scaleBy(x:1,y:-1)
    art.render(ctx){render(ctx)}
    precondition(art.error == nil)
    return ctx.makeImage()!
}
func save(_ image:CGImage,_ name:String){
    let url=URL(fileURLWithPath:dest+"/"+name+".png")
    let place = CGImageDestinationCreateWithURL(url as CFURL,UTType.png.identifier as CFString,1,nil)!
    CGImageDestinationAddImage(place,image,nil)
    precondition(CGImageDestinationFinalize(place))
}
let board = bitmap(1400,1040){ ctx in
    ctx.setFillColor(CGColor(srgbRed:0.987,green:0.975,blue:0.94,alpha:1));ctx.fill(CGRect(x:0,y:0,width:1400,height:1040))
    art.js.evaluateScript("""
    for(let r=0;r<4;r++) cat(cg,{x:175+r*350,y:152,unit:2.6,coat:r,t:.17});
    for(let i=0;i<clips.length;i++) cat(cg,{x:92+i%8*174,y:397+Math.floor(i/8)*185,unit:1.36,id:clips[i].id,t:.42,dir:i<3?2:0,coat:i%4});
    for(let i=0;i<8;i++)for(let j=0;j<2;j++)cat(cg,{x:92+i*174,y:764+j*175,unit:1.34,coat:j?0:1,dir:i,id:j?'run':'walk',t:i/9});
    """)
}
save(board,"poses")
let runs=bitmap(1450,840){ctx in
    ctx.setFillColor(CGColor(gray:0.92,alpha:1));ctx.fill(CGRect(x:0,y:0,width:1450,height:840))
    art.js.evaluateScript("""
    for(let i=0;i<24;i++)cat(cg,{x:122+i%6*240,y:100+Math.floor(i/6)*205,unit:1.7,id:'run',t:i/24,dir:2});
    """)
}
save(runs,"runs")
let taps=bitmap(1360,890){ ctx in
  ctx.setFillColor(CGColor(gray:0.92,alpha:1));ctx.fill(CGRect(x:0,y:0,width:1360,height:890))
  art.js.evaluateScript("""
    for(let i=0;i<12;i++) {
      let side=i<6?-1:1, x=172+i%4*338,y=146+Math.floor(i/4)*295;
      let u=side*(32+i%3*5),v=-20+12.4*(i%6);
      let S=solvePaw(.425,side,u,v,side>0?1:2);
      cat(cg,{id:'right',t:.425,x,y,unit:2.44,strike:S});
      pen(cg).e('#FFBF20',x+2.44*u,y+2.44*v,6,6,ink,2)
    }
    """)
}
save(taps,"contact")
func gif(_ index:Int, _ callback:String, _ count:Int, _ width:Int, _ height:Int, _ stills:[Int]){
    let url=URL(fileURLWithPath:CommandLine.arguments[index])
    let writer=CGImageDestinationCreateWithURL(url as CFURL,UTType.gif.identifier as CFString,count,nil)!
    CGImageDestinationSetProperties(writer,[kCGImagePropertyGIFDictionary:[kCGImagePropertyGIFLoopCount:0]] as CFDictionary)
    for i in 0..<count {
        autoreleasepool {
            let pic=bitmap(width,height){ctx in
                ctx.setFillColor(CGColor(srgbRed:0.923,green:0.923,blue:0.923,alpha:1))
                ctx.fill(CGRect(x:0,y:0,width:width,height:height))
                art.js.objectForKeyedSubscript(callback).call(withArguments:[i])
            }
            if stills.contains(i){save(pic,"\(callback)-\(i)")}
            CGImageDestinationAddImage(writer,pic,[kCGImagePropertyGIFDictionary:[kCGImagePropertyGIFDelayTime:0.02]] as CFDictionary)
        }
    }
    precondition(CGImageDestinationFinalize(writer))
}
if CommandLine.arguments.count>2 {
    art.js.evaluateScript(try String(contentsOfFile:"Source/motion.js",encoding:.utf8))
    art.js.evaluateScript(try String(contentsOfFile:"Test/preview.js",encoding:.utf8))
    gif(2,"replay",568,700,344,[49,65,68,69,70,75,105,108,237,270,407])
}
if CommandLine.arguments.count>3 {
    art.js.evaluateScript(try String(contentsOfFile:"Test/rear-preview.js",encoding:.utf8))
    gif(3,"showRear",175,448,324,[1,33,35,40,41,51,66,119,125])
}
