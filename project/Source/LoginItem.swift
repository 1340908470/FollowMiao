import AppKit
import ServiceManagement

// No preferences flag. The user can also change this in System Settings.
protocol LoginService {
    var status:SMAppService.Status { get }
    func register() throws
    func unregister() throws
}
extension SMAppService:LoginService {}

struct LoginItem {
    enum State:String {case off, on, approval, unavailable}
    let service:LoginService
    init(service:LoginService = SMAppService.mainApp) {self.service=service}

    var state:State {
        switch service.status {
        case .enabled:return .on
        case .notRegistered:return .off
        case .requiresApproval:return .approval
        case .notFound:return .unavailable
        @unknown default:return .unavailable
        }
    }

    // Only a direct switch or menu action writes a login item. If the user
    // disabled it in System Settings, offer the settings pane instead.
    func setEnabled(_ enabled:Bool) throws {
        switch (enabled,state) {
        case (true,.off):try service.register()
        case (false,.on),(false,.approval):try service.unregister()
        default:break
        }
    }

    static func isLoginLaunch(_ event:NSAppleEventDescriptor?)->Bool {
        event?.eventID == kAEOpenApplication &&
        event?.paramDescriptor(forKeyword:keyAEPropData)?.enumCodeValue == keyAELaunchedAsLogInItem
    }
}
