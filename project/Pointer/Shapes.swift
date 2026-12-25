import CoreGraphics
import Foundation

// The gold centre is always the actual mouse hotspot. Only the surrounding
// marks change. Draw in logical points, then rasterize at four backing scales.
enum Symbol: Equatable {
    case dot, button, open, closed, cross, beam, vertical
    case resize(Int,Bool)
    case magnify(Bool)
    case copy, link, blocked, menu
    func render(_ g:CGContext){
        let white=CGColor(gray:1,alpha:0.99),ink=CGColor(gray:0.055,alpha:1)
        let gold=CGColor(srgbRed:1,green:0.756,blue:0.085,alpha:1)
        g.setLineJoin(.round);g.setLineCap(.round)
        func disc(_ color:CGColor,_ x:CGFloat,_ y:CGFloat,_ r:CGFloat){
            g.setFillColor(color)
            g.fillEllipse(in:CGRect(x:x-r,y:y-r,width:2*r,height:2*r))
        }
        func spot(_ r:CGFloat=3.8){
            disc(white,0,0,r+2.1);disc(ink,0,0,r+1.1);disc(gold,0,0,r)
        }
        func line(_ color:CGColor,_ width:CGFloat,_ points:CGFloat...){
            g.beginPath();g.move(to:CGPoint(x:points[0],y:points[1]))
            for i in stride(from:2,to:points.count,by:2){
                g.addLine(to:CGPoint(x:points[i],y:points[i+1]))
            }
            g.setStrokeColor(color);g.setLineWidth(width);g.strokePath()
        }
        func outlined(_ draw:(CGColor,CGFloat)->Void){
            draw(white,3.6);draw(ink,1.65)
        }
        switch self {
        case .dot:spot()
        case .button:
            spot(5.0);disc(ink,0,0,2.15);disc(gold,0,0,0.95)
        case .beam,.vertical:
            if self == .vertical {g.rotate(by:.pi/2)}
            outlined{ c,w in
                line(c,w,0,-8.5,0,8.5)
                line(c,w,-3.4,-9,0,-8.2,3.4,-9)
                line(c,w,-3.4,9,0,8.2,3.4,9)
            }
            disc(ink,0,0,2.28);disc(gold,0,0,1.54)
        case .open,.closed:
            let k:CGFloat=self == .closed ? 0.71:1
            for color in [white,ink,gold] {
                let edge:CGFloat = color === white ? 1.95:color === ink ? 1:0
                for i in -1...1{
                    disc(color,CGFloat(i)*5.2*k,(i==0 ? -7.1:-5.35)*k,1.74*k+edge)
                }
                disc(color,0,0.8,4.05*k+edge)
                for side:CGFloat in [-1,1] {disc(color,side*2*k,2*k,2.8*k+edge)}
            }
            if self == .closed {disc(ink,0,0,1.3)}
        case .cross:
            outlined{c,w in
                for i:CGFloat in [-1,1]{
                    line(c,w,4*i,0,9*i,0);line(c,w,0,4*i,0,9*i)
                }
            }
            spot(1.9)
        case .resize(let turn,let both):
            g.rotate(by:CGFloat(turn)*CGFloat.pi/4)
            outlined{c,w in
                for direction:CGFloat in (both ? [-1,1] : [1]){
                    line(c,w,5*direction,-3.5,9*direction,0,5*direction,3.5)
                    line(c,w,0,0,9*direction,0)
                }
            }
            spot(2.15)
        case .magnify(let plus):
            outlined{c,w in
                g.setStrokeColor(c);g.setLineWidth(w)
                g.strokeEllipse(in:CGRect(x:-6.3,y:-6.3,width:12.6,height:12.6))
                line(c,w+0.5,4.7,4.7,9,9)
            }
            disc(gold,0,0,4.6);line(ink,1.55,-2.2,0,2.2,0)
            if plus {line(ink,1.55,0,-2.2,0,2.2)}
        case .blocked:
            spot(5.55);line(ink,1.85,-3.8,-3.8,3.8,3.8)
        case .copy,.link,.menu:
            spot(3.3)
            disc(white,6.5,6.5,5.35);disc(ink,6.5,6.5,4.4)
            if self == .copy {
                line(gold,1.45,4.3,6.5,8.7,6.5);line(gold,1.45,6.5,4.3,6.5,8.7)
            }else if self == .link {
                line(gold,1.4,4.6,8.3,8.1,4.9);line(gold,1.4,5.3,4.9,8.1,4.9,8.1,7.5)
            }else{
                for i:CGFloat in [5.1,7.9]{line(gold,1.2,4.6,i,8.4,i)}
            }
        }
    }
}
extension Pointer {
    static func make(_ style:Symbol)->Pointer{
        let size = style == .dot ? 20:24
        let images=[1,2,3,4].map { factor -> CGImage in
            let d=factor*size
            let g=CGContext(data:nil,width:d,height:d,bitsPerComponent:8,bytesPerRow:0,
                    space:CGColorSpace(name:CGColorSpace.sRGB)!,bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
            g.translateBy(x:CGFloat(d)/2,y:CGFloat(d)/2)
            g.scaleBy(x:CGFloat(factor),y:-CGFloat(factor))
            style.render(g)
            return g.makeImage()!
        }
        return Pointer(size:CGSize(width:size,height:size),hotspot:CGPoint(x:size/2,y:size/2),
                       count:1,duration:0,pictures:images as CFArray)
    }
}
