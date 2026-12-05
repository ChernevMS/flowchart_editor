import AppKit
import CoreGraphics

let staging = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let resources = URL(fileURLWithPath: CommandLine.arguments[2], isDirectory: true)

enum Palette: String, CaseIterable {
    case light = "Light"
    case dark = "Dark"

    var gradient: [CGColor] {
        switch self {
        case .light:
            return [CGColor(red: 0.97, green: 0.97, blue: 0.98, alpha: 1),
                    CGColor(red: 0.77, green: 0.79, blue: 0.83, alpha: 1)]
        case .dark:
            return [CGColor(red: 0.13, green: 0.13, blue: 0.14, alpha: 1),
                    CGColor(red: 0.036, green: 0.036, blue: 0.043, alpha: 1)]
        }
    }

    var symbol: CGColor {
        switch self {
        case .light: return CGColor(red: 0.13, green: 0.15, blue: 0.19, alpha: 1)
        case .dark: return CGColor(red: 0.93, green: 0.93, blue: 0.96, alpha: 1)
        }
    }

    var accent: CGColor {
        switch self {
        case .light: return CGColor(red: 0.04, green: 0.35, blue: 0.78, alpha: 1)
        case .dark: return CGColor(red: 0.35, green: 0.64, blue: 1, alpha: 1)
        }
    }

    var rim: CGColor {
        switch self {
        case .light: return CGColor(red: 0.45, green: 0.48, blue: 0.53, alpha: 0.55)
        case .dark: return CGColor(red: 0.39, green: 0.39, blue: 0.43, alpha: 0.48)
        }
    }
}

func makeIcon(size: Int, name: String, palette: Palette, iconset: URL) throws {
    let space = CGColorSpace(name: CGColorSpace.sRGB)!
    guard let context = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                                  space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else {
        throw CocoaError(.fileWriteUnknown)
    }
    let scale = CGFloat(size) / 1024
    context.scaleBy(x: scale, y: scale)
    context.translateBy(x: 512, y: 512)
    context.scaleBy(x: 1.06, y: 1.06)
    context.translateBy(x: -512, y: -512)
    let field = CGRect(x: 112, y: 112, width: 800, height: 800)
    let background = CGPath(roundedRect: field, cornerWidth: 184, cornerHeight: 184, transform: nil)
    context.saveGState()
    context.setShadow(offset: CGSize(width: 0, height: -12), blur: 20,
                      color: CGColor(red: 0.02, green: 0.02, blue: 0.03, alpha: 0.26))
    context.setFillColor(palette.gradient[1])
    context.addPath(background)
    context.fillPath()
    context.restoreGState()
    context.saveGState()
    context.addPath(background)
    context.clip()
    let gradient = CGGradient(colorsSpace: space,
                               colors: palette.gradient as CFArray,
                               locations: [0, 1])!
    context.drawLinearGradient(gradient, start: CGPoint(x: 136, y: 930),
                               end: CGPoint(x: 773, y: 127), options: [.drawsAfterEndLocation])
    context.restoreGState()
    let rimField = field.insetBy(dx: 4, dy: 4)
    context.addPath(CGPath(roundedRect: rimField, cornerWidth: 180, cornerHeight: 180, transform: nil))
    context.setStrokeColor(palette.rim)
    context.setLineWidth(8)
    context.strokePath()
    context.setLineCap(.round)
    context.setLineJoin(.round)
    context.setLineWidth(29)
    context.setStrokeColor(palette.symbol)

    func line(_ points: [CGPoint], closed: Bool = false) {
        context.beginPath()
        context.addLines(between: points)
        if closed { context.closePath() }
        context.strokePath()
    }
    func pill(centerX: CGFloat, centerY: CGFloat, width: CGFloat, height: CGFloat) {
        let rect = CGRect(x: centerX - width / 2, y: centerY - height / 2, width: width, height: height)
        context.addPath(CGPath(roundedRect: rect, cornerWidth: height / 2, cornerHeight: height / 2, transform: nil))
        context.strokePath()
    }
    func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x, y: y) }

    pill(centerX: 478, centerY: 745, width: 246, height: 87)
    line([p(478, 700), p(478, 626)])
    line([p(478, 626), p(621, 536), p(478, 446), p(335, 536)], closed: true)
    line([p(478, 446), p(478, 366)])
    context.stroke(CGRect(x: 355, y: 274, width: 246, height: 92))
    context.setStrokeColor(palette.accent)
    line([p(635, 536), p(716, 536), p(716, 403)])
    pill(centerX: 716, centerY: 364, width: 126, height: 77)

    guard let image = context.makeImage(),
          let data = NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:]) else {
        throw CocoaError(.fileWriteUnknown)
    }
    try data.write(to: iconset.appendingPathComponent(name + ".png"))
}
for palette in Palette.allCases {
    let name = "AppIcon" + palette.rawValue
    let iconset = staging.appendingPathComponent(name + ".iconset", isDirectory: true)
    try FileManager.default.createDirectory(at: iconset, withIntermediateDirectories: true)
    for size in [16, 32, 128, 256, 512] {
        try makeIcon(size: size, name: "icon_\(size)x\(size)", palette: palette, iconset: iconset)
        try makeIcon(size: size * 2, name: "icon_\(size)x\(size)@2x", palette: palette, iconset: iconset)
    }
    let encode = Process()
    encode.executableURL = URL(fileURLWithPath: "/usr/bin/iconutil")
    encode.arguments = ["-c", "icns", iconset.path, "-o", resources.appendingPathComponent(name + ".icns").path]
    try encode.run()
    encode.waitUntilExit()
    guard encode.terminationStatus == 0 else { throw CocoaError(.fileWriteUnknown) }
}

func be32(_ value: Int) -> Data {
    var bytes = UInt32(value).bigEndian
    return withUnsafeBytes(of: &bytes) { Data($0) }
}

func iconRecords(_ name: String) throws -> Data {
    let url = resources.appendingPathComponent(name + ".icns")
    let data = try Data(contentsOf: url)
    guard data.count > 8, data.prefix(4) == Data("icns".utf8),
          data.dropFirst(4).prefix(4) == be32(data.count) else { throw CocoaError(.fileReadCorruptFile) }
    return Data(data.dropFirst(8))
}

let light = try iconRecords("AppIconLight")
let dark = try iconRecords("AppIconDark")
// IconServices stores the dark rendition as a nested sequence of ICNS records.
let darkRecord = Data([0xfd, 0xd9, 0x2f, 0xa8]) + be32(dark.count + 8) + dark
let records = light + darkRecord
try (Data("icns".utf8) + be32(records.count + 8) + records)
    .write(to: resources.appendingPathComponent("AppIcon.icns"))
