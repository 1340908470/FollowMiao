import AppKit
import JavaScriptCore

// Only expose drawing primitives to the bundled, offline animation code.
// The retained path matches Canvas semantics for fill, stroke and then clip.
final class Painter {
    let js: JSContext
    private var path = CGMutablePath()
    private var ctx: CGContext!
    private var colors = [UInt32: CGColor]()
    private(set) var error: String?

    init(_ source: String) {
        js = JSContext()!
        js.exceptionHandler = { [weak self] _, exception in
            let message = "\(exception?.toString() ?? "JavaScript error") at line \(exception?.objectForKeyedSubscript("line")?.toInt32() ?? 0)"
            self?.error = message
            NSLog("%@", message)
        }
        let command: @convention(block) (Int, Double, Double, Double, Double, Double, Double) -> Void = { [weak self] op, x, y, a, b, r, f in
            guard let self, let g = self.ctx else {return}
            switch op {
            case 0: self.path = CGMutablePath()
            case 1: self.path.move(to: CGPoint(x:x,y:y))
            case 2: self.path.addLine(to: CGPoint(x:x,y:y))
            case 3: self.path.addQuadCurve(to: CGPoint(x:a,y:b), control: CGPoint(x:x,y:y))
            case 4: self.path.addCurve(to: CGPoint(x:r,y:f), control1: CGPoint(x:x,y:y), control2: CGPoint(x:a,y:b))
            case 5: self.path.closeSubpath()
            case 6: self.path.addEllipse(in: CGRect(x:-a,y:-b,width:a*2,height:b*2),transform: CGAffineTransform(translationX:x,y:y).rotated(by:r))
            case 7: g.addPath(self.path);g.setFillColor(self.color(UInt32(x)));g.fillPath()
            case 8: g.addPath(self.path);g.setLineWidth(y);g.setStrokeColor(self.color(UInt32(x)));g.strokePath()
            case 9: g.saveGState()
            case 10: g.restoreGState()
            case 11: g.translateBy(x:x,y:y)
            case 12: g.scaleBy(x:x,y:y)
            case 13: g.rotate(by:x)
            case 14: g.addPath(self.path);g.clip()
            default: break
            }
        }
        js.setObject(command, forKeyedSubscript:"drawOp" as NSString)
        js.evaluateScript("""
        const palette = {};
        function rgba(s){return palette[s]??(palette[s]=parseInt(s.length===7?s.slice(1)+'FF':s.slice(1),16))}
        const cg={
          beginPath(){drawOp(0)},moveTo(x,y){drawOp(1,x,y)},lineTo(x,y){drawOp(2,x,y)},
          quadraticCurveTo(...a){drawOp(3,...a)},bezierCurveTo(...a){drawOp(4,...a)},closePath(){drawOp(5)},
          ellipse(x,y,a,b,r){drawOp(6,x,y,a,b,r)},fill(){drawOp(7,rgba(this.fillStyle))},
          stroke(){drawOp(8,rgba(this.strokeStyle),this.lineWidth)},save(){drawOp(9)},restore(){drawOp(10)},
          translate(x,y){drawOp(11,x,y)}, scale(x,y){drawOp(12,x,y)}, rotate(a){drawOp(13,a)}, clip(){drawOp(14)}
        };
        """)
        js.evaluateScript(source)
    }

    private func color(_ n: UInt32) -> CGColor {
        if let cached = colors[n] {return cached}
        let color = CGColor(srgbRed: CGFloat(n >> 24)/255, green: CGFloat((n >> 16) & 255)/255,
                            blue: CGFloat((n >> 8) & 255)/255, alpha: CGFloat(n & 255)/255)
        colors[n]=color
        return color
    }
    func render(_ g: CGContext, draw: ()->Void) {
        g.saveGState()
        g.setLineJoin(.round);g.setLineCap(.round)
        ctx=g
        draw()
        ctx=nil
        g.restoreGState()
    }
}
