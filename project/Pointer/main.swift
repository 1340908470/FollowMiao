import AppKit
import CoreGraphics
import Foundation

// Resolve the session cursor functions at runtime. The pet itself doesn't
// depend on these non-public macOS interfaces.
private let dylib = dlopen(nil,RTLD_LAZY)!
func api<T>(_ name:String, as type:T.Type) -> T? {
    guard let sym=dlsym(dylib,name) else {return nil}
    return unsafeBitCast(sym,to:T.self)
}
typealias Current = @convention(c) ()->Int32
typealias Fetch = @convention(c) (Int32,UnsafePointer<CChar>,UnsafeMutablePointer<CGSize>,UnsafeMutablePointer<CGPoint>,UnsafeMutablePointer<Int>,UnsafeMutablePointer<Double>,UnsafeMutablePointer<Unmanaged<CFArray>?>)->Int32
typealias Register = @convention(c) (Int32,UnsafePointer<CChar>,Bool,Bool,CGSize,CGPoint,Int,Double,CFArray,UnsafeMutablePointer<Int32>)->Int32

struct Pointer {
    let size:CGSize
    let hotspot:CGPoint
    let count:Int
    let duration:Double
    let pictures:CFArray
    static func get(_ name:String) -> Pointer? {
        guard let connection=api("CGSMainConnectionID",as:Current.self),
              let query=api("CGSCopyRegisteredCursorImages",as:Fetch.self) else {return nil}
        var s=CGSize.zero,p=CGPoint.zero,n=0,d=0.0
        var output: Unmanaged<CFArray>?
        let code=query(connection(),name,&s,&p,&n,&d,&output)
        guard code==0,let output else {return nil}
        let imgs=output.takeRetainedValue()
        guard s.width>0,s.height>0,n>0,CFArrayGetCount(imgs)>0 else {return nil}
        return Pointer(size:s,hotspot:p,count:n,duration:d,pictures:imgs)
    }
}
extension Pointer {
    private var bitmaps:[CGImage] {pictures as! [CGImage]}
    func matches(_ other:Pointer) -> Bool {
        guard size==other.size,hotspot==other.hotspot,count==other.count,
              CFArrayGetCount(pictures)==CFArrayGetCount(other.pictures) else {return false}
        func pixels(_ img:CGImage) -> Data? {
            guard let canvas=CGContext(data:nil,width:img.width,height:img.height,bitsPerComponent:8,bytesPerRow:img.width*4,space:CGColorSpace(name:CGColorSpace.sRGB)!,bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue) else {return nil}
            canvas.draw(img,in:CGRect(x:0,y:0,width:img.width,height:img.height))
            return Data(bytes:canvas.data!,count:img.width*img.height*4)
        }
        let sorted=other.bitmaps.sorted{$0.width<$1.width}
        for (a,b) in zip(bitmaps.sorted{$0.width<$1.width}, sorted){
            guard a.width==b.width,a.height==b.height,let pix=pixels(a),pix==pixels(b) else{return false}
        }
        return true
    }
    func install(_ name:String) -> Bool {
        guard let connection=api("CGSMainConnectionID",as:Current.self),
              let put=api("CGSRegisterCursorWithImages",as:Register.self) else{return false}
        var seed:Int32=0
        return put(connection(),name,true,true,size,hotspot,count,duration,pictures,&seed)==0
    }
}
// Each entry owns only its own replacement, for exactly the pipe's lifetime.
struct Change {
    let key:String
    let before:Pointer
    let after:Pointer
    func restore()->Bool {
        for _ in 0..<3 {
            guard let current=Pointer.get(key) else {continue}
            if !current.matches(after) {return true} // Someone else changed it.
            if before.install(key),Pointer.get(key)?.matches(before)==true {return true}
        }
        return false
    }
}
struct Role {
    let keys:[String]
    let cursor:NSCursor
    let symbol:Symbol
    init(_ number:Int,_ cursor:NSCursor,_ symbol:Symbol){
        keys=["com.apple.cursor."+String(number)];self.cursor=cursor;self.symbol=symbol
    }
    init(_ name:String,_ cursor:NSCursor,_ symbol:Symbol){
        keys=["com.apple.coregraphics."+name+"S","com.apple.coregraphics."+name]
        self.cursor=cursor;self.symbol=symbol
    }
    static var all:[Role]{
        var list:[Role]=[
          Role("Arrow",.arrow,.dot),Role("IBeam",.iBeam,.beam),
          Role(26,.iBeamCursorForVerticalLayout,.vertical),Role(13,.pointingHand,.button),
          Role(11,.closedHand,.closed),Role(12,.openHand,.open),
          Role(20,.crosshair,.cross),Role(19,.resizeLeftRight,.resize(0,true)),
          Role(23,.resizeUpDown,.resize(2,true)),
          Role(17,.resizeLeft,.resize(4,false)),Role(18,.resizeRight,.resize(0,false)),
          Role(21,.resizeUp,.resize(6,false)),Role(22,.resizeDown,.resize(2,false)),
          Role(2,.dragLink,.link),Role(5,.dragCopy,.copy),
          Role(3,.operationNotAllowed,.blocked),Role(24,.contextualMenu,.menu)
        ]
        if #available(macOS 15.0, *) {
            list += [
              Role(42,.zoomIn,.magnify(true)),Role(43,.zoomOut,.magnify(false)),
              Role(28,.frameResize(position:.left,directions:.all),.resize(0,true)),
              Role(32,.frameResize(position:.top,directions:.all),.resize(2,true)),
              Role(30,.frameResize(position:.topRight,directions:.all),.resize(-1,true)),
              Role(34,.frameResize(position:.topLeft,directions:.all),.resize(1,true))
            ]
        }
        return list
    }
    func snapshot()->Change? {
        // Some variants are registered lazily. Ask AppKit for the role, then
        // verify the hotspot and image geometry before using a numeric key.
        let size=cursor.image.size,hotspot=cursor.hotSpot
        for key in keys {
            guard let old=Pointer.get(key),old.count==1,old.size==size,old.hotspot==hotspot else {continue}
            let after=Pointer.make(symbol)
            if old.matches(after){return nil}
            return Change(key:key,before:old,after:after)
        }
        return nil
    }
}
func status(_ s:String) {
    let data=Array((s+"\n").utf8)
    data.withUnsafeBytes { raw in
        while Darwin.write(STDOUT_FILENO,raw.baseAddress!,raw.count)<0 && errno==EINTR {}
    }
}
func serve(){
    signal(SIGPIPE,SIG_IGN)
    NSApplication.shared.setActivationPolicy(.prohibited)
    let set=Role.all.compactMap{$0.snapshot()}
    guard let arrow=set.first,arrow.key.hasPrefix("com.apple.coregraphics.Arrow") else {
        status("unavailable");return
    }
    var attempted=[Change](),ready=false
    for change in set{
        guard Pointer.get(change.key)?.matches(change.before)==true,
              change.after.install(change.key) else {
            if change.key==arrow.key {break}
            continue
        }
        // Record the responsibility BEFORE reading the server back. Even
        // if every read below fails, cleanup will revisit this exact key.
        attempted.append(change)
        var verified=false
        for _ in 0..<3 {
            if let image=Pointer.get(change.key),image.matches(change.after){
                verified=true;break
            }
        }
        if change.key==arrow.key {
            if !verified {break}
            ready=true
        }
    }
    if ready {
        status("ready")
        _=FileHandle.standardInput.readData(ofLength:1)
    }
    var ok=true
    for item in attempted.reversed(){
        if !item.restore(){ok=false}
    }
    status(ok ? (ready ? "restored":"unavailable"):"failed")
}
serve()
