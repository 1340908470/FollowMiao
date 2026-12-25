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
for n in [16,32,128,256,512] {
    for m in [1,2] {
        let d=n*m
        let icon=bitmap(d,d){ ctx in
            let s=Double(d)/1024.0
            ctx.scaleBy(x:s,y:s)
            ctx.saveGState()
            ctx.setShadow(offset:CGSize(width:0,height:13),blur:23,color:CGColor(gray:0,alpha:0.21))
            ctx.addPath(CGPath(roundedRect:CGRect(x:96,y:96,width:832,height:832),cornerWidth:189,cornerHeight:189,transform:nil))
            ctx.setFillColor(CGColor(srgbRed:1,green:0.77,blue:0.168,alpha:1));ctx.fillPath()
            ctx.restoreGState()
            art.js.evaluateScript("""
              cat(cg,{x:490,y:501,unit:7.6,avatar:true});
              pen(cg).e('#FFC72C',739,733,73,73,ink,20);
            """)
        }
        save(icon,"Cat.iconset/icon_\(n)x\(n)"+(m==2 ? "@2x":""))
    }
}
