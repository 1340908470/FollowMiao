import Foundation
let p=Process(), command=Pipe(), out=Pipe()
p.executableURL=URL(fileURLWithPath:CommandLine.arguments[1],relativeTo:URL(fileURLWithPath:FileManager.default.currentDirectoryPath,isDirectory:true)).standardizedFileURL
p.standardInput=command
p.standardOutput=out
try p.run()
let applied=String(decoding:out.fileHandleForReading.availableData,as:UTF8.self)
print(applied)
try command.fileHandleForWriting.close()
p.waitUntilExit()
let restored=String(decoding:out.fileHandleForReading.readDataToEndOfFile(),as:UTF8.self)
print(restored)
exit(p.terminationStatus==0 && applied=="ready\n" && restored=="restored\n" ? 0:1)
