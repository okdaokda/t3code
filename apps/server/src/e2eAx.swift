// Prints what the Simulator window shows through macOS accessibility: role|subrole|label|x|y|w|h
import AppKit
import ApplicationServices
func at(_ e: AXUIElement, _ k: String) -> AnyObject? { var v: AnyObject?; AXUIElementCopyAttributeValue(e, k as CFString, &v); return v }
func box(_ e: AXUIElement) -> CGRect { var p = CGPoint.zero, s = CGSize.zero; if let v = at(e, "AXPosition") { AXValueGetValue(v as! AXValue, .cgPoint, &p) }; if let v = at(e, "AXSize") { AXValueGetValue(v as! AXValue, .cgSize, &s) }; return CGRect(origin: p, size: s) }
var n = 0
func walk(_ e: AXUIElement, _ d: Int) {
  n += 1; if n > 4000 || d > 60 { return }
  let r = at(e, "AXRole") as? String ?? "", sr = at(e, "AXSubrole") as? String ?? "", b = box(e)
  let t = [at(e, "AXDescription") as? String, at(e, "AXTitle") as? String].compactMap { $0 }.first { !$0.isEmpty } ?? ""
  if r != "AXMenuBar" { print("\(r)|\(sr)|\(t.replacingOccurrences(of: "\n", with: " ").prefix(60))|\(Int(b.minX))|\(Int(b.minY))|\(Int(b.width))|\(Int(b.height))"); for c in at(e, "AXChildren") as? [AXUIElement] ?? [] { walk(c, d + 1) } }
}
print("trusted|\(AXIsProcessTrusted())")
guard let a = NSRunningApplication.runningApplications(withBundleIdentifier: "com.apple.iphonesimulator").first else { print("no simulator"); exit(1) }
let app = AXUIElementCreateApplication(a.processIdentifier); AXUIElementSetMessagingTimeout(app, 20)
for w in at(app, "AXWindows") as? [AXUIElement] ?? [] { walk(w, 0) }
