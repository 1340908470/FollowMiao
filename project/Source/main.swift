import AppKit
import ServiceManagement
import WebKit
import UniformTypeIdentifiers

private func resource(_ name:String, _ ext:String) -> String {
    guard let url=Bundle.main.url(forResource:name,withExtension:ext),
          let data=try? String(contentsOf:url,encoding:.utf8) else {
        let message=NSAlert()
        message.messageText="无法打开跟屁喵"
        message.informativeText="缺少 "+name+"."+ext+"，请使用完整的应用包。"
        message.runModal()
        exit(1)
    }
    return data
}
final class App: NSObject, NSApplicationDelegate, NSWindowDelegate, NSMenuDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    private let store=UserDefaults.standard
    private var web: WKWebView!
    private var window: NSWindow!
    private var bar: NSStatusItem!
    private var toggleItem: NSMenuItem!
    private let login=LoginItem()
    private var loginItem:NSMenuItem!
    private var coatItems=[NSMenuItem]()
    private var options=Choices()
    private let dot=Dot()
    private var dotItem:NSMenuItem!
    private var traceItem:NSMenuItem!
    private var reportItem:NSMenuItem!
    private var showWhenReady=false
    private var traceReport=""
    private var dotWanted=true
    private var enabled=true
    private var ready=false
    private var previewMode = -1
    private var pet:DesktopClient!
    private let names=["芝麻","橘子","糯米","芋泥"]

    func applicationDidFinishLaunching(_ notification: Notification) {
        let background=LoginItem.isLoginLaunch(NSAppleEventManager.shared().currentAppleEvent)
        if let raw=store.data(forKey:"choices"),let saved=try? JSONDecoder().decode(Choices.self,from:raw),saved.valid {options=saved}
        enabled=store.object(forKey:"enabled") as? Bool ?? true
        dotWanted=store.object(forKey:"dotWanted") as? Bool ?? true
        pet=DesktopClient(helper:Bundle.main.bundleURL.appendingPathComponent("Contents/Helpers/FollowDesktop")) {
            resource("cat","js")+"\n"+resource("motion","js")
        }
        setupMenus()
        let available=NSScreen.main?.visibleFrame.size ?? CGSize(width:1100,height:760)
        let frame=CGRect(x:0,y:0,width:min(1100,available.width-32),height:min(728,available.height-68))
        window=NSWindow(contentRect:frame,styleMask:[.titled,.closable,.miniaturizable,.resizable],backing:.buffered,defer:false)
        window.title="跟屁喵"
        window.contentMinSize=NSSize(width:790,height:560)
        window.titlebarAppearsTransparent=true
        window.titleVisibility = .hidden
        window.backgroundColor=NSColor(srgbRed:0.922,green:0.922,blue:0.922,alpha:1)
        window.isReleasedWhenClosed=false
        window.delegate=self
        window.center()
        if !background {openWindow()}
        sync()
    }
    @discardableResult private func item(_ menu:NSMenu,_ title:String,_ fn:Selector,_ key:String="") -> NSMenuItem {
        let it=menu.addItem(withTitle:title,action:fn,keyEquivalent:key)
        it.target=self
        return it
    }
    private func setupMenus() {
        bar=NSStatusBar.system.statusItem(withLength:NSStatusItem.squareLength)
        bar.button?.image=NSImage(systemSymbolName:"pawprint.fill",accessibilityDescription:"跟屁喵")
        bar.button?.toolTip="跟屁喵"
        let menu=NSMenu()
        menu.delegate=self
        item(menu,"打开跟屁喵",#selector(openWindow))
        toggleItem=item(menu,"桌面跟随",#selector(toggle))
        dotItem=item(menu,"金点指针",#selector(toggleDot))
        loginItem=item(menu,"开机自启动",#selector(toggleLogin))
        menu.addItem(.separator())
        traceItem=item(menu,"排查卡顿（20 秒）",#selector(startTrace))
        reportItem=item(menu,"查看上次卡顿报告",#selector(reportTrace))
        reportItem.isHidden=true
        menu.addItem(.separator())
        for (i,n) in names.enumerated(){
            let entry=item(menu,n,#selector(pick(_:)))
            entry.tag=i;coatItems.append(entry)
        }
        menu.addItem(.separator())
        item(menu,"退出跟屁喵",#selector(quit),"q")
        bar.menu=menu
        let root=NSMenu(),appMenu=NSMenu()
        root.addItem(NSMenuItem());root.items[0].submenu=appMenu
        item(appMenu,"显示互动区",#selector(openWindow),"1")
        item(appMenu,"切换桌面跟随",#selector(toggle),"d")
        appMenu.addItem(.separator())
        item(appMenu,"关闭窗口",#selector(closeScene),"w")
        item(appMenu,"退出跟屁喵",#selector(quit),"q")
        let edit=NSMenu(title:"编辑")
        for (name,sel,key) in [("剪切","cut:","x"),("复制","copy:","c"),("粘贴","paste:","v"),("全选","selectAll:","a")] {
            edit.addItem(withTitle:name,action:NSSelectorFromString(sel),keyEquivalent:key)
        }
        root.addItem(NSMenuItem());root.items[1].submenu=edit
        NSApp.mainMenu=root
    }
    @objc private func startTrace(){
        if pet.recording {
            showWhenReady=true
            traceItem.title="正在汇总…"
            traceItem.isEnabled=false
            pet.finish()
            return
        }
        guard enabled else { showMessage("请先打开桌面跟随。");return }
        showWhenReady=false
        traceItem.title="停止计时并查看报告"
        bar.button?.title="•"
        bar.button?.toolTip="跟屁喵正在计时，20 秒后点猫爪查看报告"
        pet.begin { [weak self] report in self?.traceFinished(report) }
    }
    private func traceFinished(_ report:String){
        traceReport=report
        reportItem.isHidden=false
        traceItem.isEnabled=enabled
        traceItem.title="排查卡顿（20 秒）"
        bar.button?.title=""
        bar.button?.toolTip="跟屁喵 · 计时完成，点猫爪查看报告"
        if showWhenReady {showWhenReady=false;reportTrace()}
    }
    @objc private func reportTrace(){
        let alert=NSAlert()
        alert.messageText="桌面动画计时报告"
        alert.informativeText=traceReport
        alert.addButton(withTitle:"关闭")
        alert.addButton(withTitle:"复制报告")
        if alert.runModal() == .alertSecondButtonReturn {
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(traceReport,forType:.string)
        }
    }
    func menuWillOpen(_ menu:NSMenu){refreshLogin()}
    func applicationDidBecomeActive(_ notification:Notification){refreshLogin()}
    private func refreshLogin(){
        guard let loginItem=loginItem else {return}
        let state=login.state
        loginItem.state=state == .on ? .on : (state == .approval ? .mixed : .off)
        loginItem.title=state == .approval ? "开机自启动（待允许）…" : "开机自启动"
        if ready {web.evaluateJavaScript("window.receiveStartup('\(state.rawValue)')")}
    }
    @objc private func toggleLogin(){setLogin(login.state != .on)}
    private func setLogin(_ enabled:Bool){
        defer {refreshLogin()}
        do {
            try login.setEnabled(enabled)
            if enabled && login.state == .approval {
                let alert=NSAlert()
                alert.messageText="开机自启动还需要系统允许"
                alert.informativeText="请在系统设置的「登录项」中允许跟屁喵。也可以移除此登录项。"
                alert.addButton(withTitle:"打开系统设置")
                alert.addButton(withTitle:"移除登录项")
                alert.addButton(withTitle:"取消")
                switch alert.runModal() {
                case .alertFirstButtonReturn:SMAppService.openSystemSettingsLoginItems()
                case .alertSecondButtonReturn:try login.setEnabled(false)
                default:break
                }
            } else if login.state != (enabled ? .on : .off) {
                showMessage("未能更新开机自启动。请在「系统设置」的「登录项」中检查跟屁喵。")
            }
        } catch {
            showMessage("无法更改开机自启动。请将跟屁喵放在「应用程序」中，再检查系统的登录项设置。\n"+error.localizedDescription)
        }
    }
    @objc private func openWindow(){
        // A login launch needs only the menu bar and the desktop companion.
        if web == nil {
            let config=WKWebViewConfiguration()
            config.websiteDataStore = .nonPersistent()
            config.userContentController.add(self,name:"pet")
            web=WKWebView(frame:window.contentLayoutRect,configuration:config)
            web.navigationDelegate=self
            web.allowsBackForwardNavigationGestures=false
            window.contentView=web
            web.loadHTMLString(resource("index","html"),baseURL:nil)
        }
        NSApp.setActivationPolicy(.regular)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        updatePreview()
    }
    @objc private func closeScene(){window.performClose(nil)}
    @objc private func quit(){NSApp.terminate(nil)}
    @objc private func toggle(){enabled.toggle();store.set(enabled,forKey:"enabled");sync()}
    @objc private func toggleDot(){dotWanted.toggle();store.set(dotWanted,forKey:"dotWanted");sync()}
    @objc private func pick(_ sender:NSMenuItem) {options.coat=sender.tag;saveChoices();sync()}
    private func saveChoices(){if let encoded=try? JSONEncoder().encode(options){store.set(encoded,forKey:"choices")}}
    private func sync(sendToWindow:Bool=true){
        toggleItem.state=enabled ? .on:.off
        for (i,it) in coatItems.enumerated(){it.state=i==options.coat ? .on:.off}
        if !enabled {pet.finish()}
        traceItem.isEnabled=enabled && !showWhenReady
        updateDesktop()
        if enabled && dotWanted && !dot.active {
            if !dot.start(){dotWanted=false;showMessage(dot.recoveryFailed ? "未能确认恢复所有指针。如仍有异常，可注销并重新登录。" : "这次未能启用金点指针，已保留系统指针。")}
        } else if (!enabled || !dotWanted) && dot.active {
            releaseDot()
        }
        dotItem.isEnabled=enabled
        dotItem.state=dot.active ? .on:.off
        if ready && sendToWindow,let data=try? JSONEncoder().encode(options),let s=String(data:data,encoding:.utf8) {
            web.evaluateJavaScript("window.receivePrefs("+s+","+(enabled ? "true":"false")+","+(dot.active ? "true":"false")+")")
        }
    }
    private func updateDesktop(closing:Bool=false){
        let inside = !closing && window.isVisible && !window.isMiniaturized && window.isKeyWindow
        pet.update(DesktopSettings(enabled:enabled,choices:options,excludedFrame:inside ? window.frame:nil))
    }
    // The interactive canvas lives in WebKit. Don't keep compositing its
    // full-size preview when only the desktop companion is in use.
    private func updatePreview(closing:Bool=false){
        updateDesktop(closing:closing)
        guard ready else{return}
        let visible = !closing && window.isVisible && !window.isMiniaturized && window.occlusionState.contains(.visible)
        let mode = visible ? (window.isKeyWindow ? 2:1) : 0
        guard previewMode != mode else{return}
        previewMode=mode
        web.evaluateJavaScript("window.receivePreview(\(mode))")
    }
    func windowDidMove(_ notification:Notification){updateDesktop()}
    func windowDidResize(_ notification:Notification){updateDesktop()}
    func windowDidChangeScreen(_ notification:Notification){updateDesktop()}
    func windowDidBecomeKey(_ notification:Notification){updatePreview()}
    func windowDidResignKey(_ notification:Notification){updatePreview()}
    func windowDidChangeOcclusionState(_ notification:Notification){updatePreview()}
    func windowDidMiniaturize(_ notification:Notification){updatePreview()}
    func windowDidDeminiaturize(_ notification:Notification){updatePreview()}
    func windowWillClose(_ notification: Notification){
        updatePreview(closing:true)
        NSApp.setActivationPolicy(.accessory)
    }
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool)->Bool {
        openWindow();return true
    }
    private func showMessage(_ text:String){
        let alert=NSAlert();alert.messageText=text;alert.runModal()
    }
    private func releaseDot(){
        if !dot.stop(){showMessage("系统未确认还原全部指针。如金点仍在，可注销并重新登录当前 Mac 账户。")}
    }
    func applicationWillTerminate(_ notification:Notification){pet?.shutdown();releaseDot()}
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView){
        ready=false;webView.loadHTMLString(resource("index","html"),baseURL:nil)
    }
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping (WKNavigationActionPolicy)->Void){
        decisionHandler(action.request.url?.absoluteString=="about:blank" ? .allow:.cancel)
    }
    func userContentController(_ userContentController:WKUserContentController,didReceive msg:WKScriptMessage){
        guard msg.frameInfo.isMainFrame,msg.webView===web,let body=msg.body as? [String:Any],let type=body["type"] as? String else {return}
        switch type {
        case "ready":ready=true;previewMode = -1;sync();refreshLogin();updatePreview()
        case "startupStatus":refreshLogin()
        case "startup":if let flag=body["data"] as? Bool {setLogin(flag)}
        case "prefs":
            guard let raw=body["data"] as? [String:Any],let data=try? JSONSerialization.data(withJSONObject:raw),
                  let v=try? JSONDecoder().decode(Choices.self,from:data),v.valid else {return}
            options=v;saveChoices();sync(sendToWindow:false)
        case "enable":if let flag=body["data"] as? Bool, flag != enabled {toggle()}
        case "dot":if enabled,let flag=body["data"] as? Bool,flag != dot.active {toggleDot()}
        case "export":
            guard let info=body["data"] as? [String:String],let name=info["name"],name.hasPrefix("Miao-"),
                  !name.contains("/"), name.hasSuffix(".png"), let s=info["image"],s.count<15_000_000,
                  let png=Data(base64Encoded:s),png.starts(with:[137,80,78,71,13,10,26,10]) else {return}
            let dialog=NSSavePanel()
            dialog.allowedContentTypes=[.png];dialog.nameFieldStringValue=name
            dialog.beginSheetModal(for:window){[weak self] result in
                guard result == .OK,let url=dialog.url else {return}
                do {
                    try png.write(to:url,options:.atomic)
                    self?.web.evaluateJavaScript("window.exportResult(true)")
                }catch{self?.web.evaluateJavaScript("window.exportResult(false)")}
            }
        default:break
        }
    }
}

let app=NSApplication.shared
let delegate=App()
app.delegate=delegate
app.setActivationPolicy(.accessory)
app.run()
