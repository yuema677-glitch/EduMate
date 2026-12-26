const { execFileSync } = require("node:child_process"),
  path = require("node:path"),
  fs = require("node:fs");
fs.mkdirSync("bin", { recursive: true });
if (process.platform === "win32") {
  const root = path.join(
    process.env.SystemRoot,
    "Microsoft.NET",
    "Framework64",
    "v4.0.30319",
  );
  const flags = [
    "/nologo",
    "/optimize+",
    "/codepage:65001",
    "/r:System.Drawing.dll",
    ...["WindowsBase", "UIAutomationClient", "UIAutomationTypes"].map(
      (n) => "/r:" + path.join(root, "WPF", n + ".dll"),
    ),
  ];
  const csc = path.join(root, "csc.exe");
  if (process.argv.includes("--fixture")) {
    execFileSync(
      csc,
      [
        ...flags,
        "/define:FIXTURE",
        "/out:" + path.resolve(".tools/TestBridge.exe"),
        path.resolve("native/WechatWindow.cs"),
      ],
      { stdio: "inherit" },
    );
    execFileSync(
      csc,
      [
        ...flags,
        "/r:System.Windows.Forms.dll",
        "/target:winexe",
        "/out:" + path.resolve(".tools/EduMateFixture.exe"),
        path.resolve("tests/Fixture.cs"),
      ],
      { stdio: "inherit" },
    );
  } else
    execFileSync(
      csc,
      [
        ...flags,
        "/out:" + path.resolve("bin/WechatWindow.exe"),
        path.resolve("native/WechatWindow.cs"),
      ],
      { stdio: "inherit" },
    );
} else if (process.platform === "darwin") {
  for (const arch of ["arm64", "x86_64"])
    execFileSync(
      "xcrun",
      [
        "swiftc",
        "-parse-as-library",
        "-target",
        arch + "-apple-macosx13.0",
        "native/WechatWindow.swift",
        "-o",
        "bin/bridge-" + arch,
      ],
      { stdio: "inherit" },
    );
  execFileSync("xcrun", [
    "lipo",
    "-create",
    "bin/bridge-arm64",
    "bin/bridge-x86_64",
    "-output",
    "bin/WechatWindow",
  ]);
}
