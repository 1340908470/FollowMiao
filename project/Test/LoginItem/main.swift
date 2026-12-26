import AppKit
import ServiceManagement

// Exercise the exact registration and startup decisions without changing the
// build machine's login items or starting a login session.
enum ExpectedFailure:Error {case denied}
final class Stub:LoginService {
    var status:SMAppService.Status = .notRegistered
    var allow=true, needsApproval=false
    var registrations=0, removals=0
    func register() throws {
        registrations+=1
        if !allow { throw ExpectedFailure.denied }
        status=needsApproval ? .requiresApproval : .enabled
    }
    func unregister() throws {
        removals+=1
        if !allow { throw ExpectedFailure.denied }
        status = .notRegistered
    }
}

let service=Stub()
let item=LoginItem(service:service)
precondition(item.state == .off && service.registrations == 0)
try item.setEnabled(true)
try item.setEnabled(true)
precondition(item.state == .on && service.registrations == 1)
service.allow=false
do {try item.setEnabled(false);fatalError("Expected denial")} catch ExpectedFailure.denied {}
precondition(item.state == .on)
service.allow=true
try item.setEnabled(false)
try item.setEnabled(false)
precondition(item.state == .off && service.removals == 2)
service.needsApproval=true
try item.setEnabled(true)
try item.setEnabled(true)
precondition(item.state == .approval && service.registrations == 2)
try item.setEnabled(false)
precondition(item.state == .off)
service.status = .enabled
precondition(item.state == .on)
service.status = .notFound
precondition(item.state == .unavailable)
precondition(!LoginItem.isLoginLaunch(nil))
func event(_ id:UInt32)->NSAppleEventDescriptor {
    NSAppleEventDescriptor(eventClass:kCoreEventClass,eventID:id,targetDescriptor:nil,
                           returnID:Int16(kAutoGenerateReturnID),transactionID:Int32(kAnyTransactionID))
}
let open=event(kAEOpenApplication)
precondition(!LoginItem.isLoginLaunch(open))
let login=NSAppleEventDescriptor(enumCode:keyAELaunchedAsLogInItem)
open.setParam(login,forKeyword:keyAEPropData)
precondition(LoginItem.isLoginLaunch(open))
let reopen=event(kAEReopenApplication)
reopen.setParam(login,forKeyword:keyAEPropData)
precondition(!LoginItem.isLoginLaunch(reopen))
print("Login item defaults, opt-in/out, approval, external changes, errors and Apple launch events OK")
