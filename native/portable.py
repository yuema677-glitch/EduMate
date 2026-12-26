"""Build portable archives from a fresh electron-builder --win --x64 --dir and verified Electron darwin-arm64 zip."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import copy, json, stat

version = json.loads(Path("package.json").read_text(encoding="utf-8-sig"))["version"]
out = Path("release") / version
win = out / "win-unpacked"
app = win / "resources/app"
assert json.loads((app/"package.json").read_text(encoding="utf-8-sig"))["version"] == version
assert (win/"resources/bin/WechatWindow.exe").is_file()
for name in ["desktop/intake.cjs","desktop/main.cjs","desktop/sheet-reader.cjs","dist/index.html","node_modules/exceljs/package.json","node_modules/unzipper/package.json"]:
    assert (app/name).is_file(), name

launch = '''#!/bin/bash
set -eu
cd "$(dirname "$0")"
exec "$PWD/Electron.app/Contents/MacOS/Electron" "$PWD/EduMate"
'''
build = '''#!/bin/bash
set -eu
cd "$(dirname "$0")"
if ! /usr/bin/xcode-select -p >/dev/null 2>&1; then
  echo "未找到 Xcode 命令行工具。仍可使用复制或截图。"
  exit 1
fi
mkdir -p EduMate/bin
/usr/bin/xcrun swiftc -parse-as-library -target arm64-apple-macosx13.0 "$PWD/WechatWindow.swift" -o "$PWD/EduMate/bin/WechatWindow"
echo "编译完成，请重启知学伴。"
'''
for platform in ["mac-arm64","win-x64"]:
    mac = platform == "mac-arm64"
    root = f"EduMate-{version}-{platform}/"
    target = out/(root[:-1]+".zip")
    with ZipFile(target,"w",ZIP_DEFLATED,compresslevel=2) as z:
        def add(name,data,exe=False):
            info = ZipInfo(root+name)
            info.create_system = 3
            info.external_attr = (0o100755 if exe else 0o100644)<<16
            z.writestr(info,data,ZIP_DEFLATED,compresslevel=2)
        for doc in ["UPGRADE_0.4.md","UPGRADE_0.3.md","学生导入模板.xlsx","师生建档模板.xlsx"]:
            add(doc,Path(doc).read_bytes())
        if mac:
            with ZipFile(".tools/mac-arm64.zip") as src:
                assert src.read("version").decode().strip()==(win/"version").read_text(encoding="utf-8-sig").strip()
                for item in src.infolist():
                    new = copy.copy(item)
                    new.filename = root+item.filename
                    z.writestr(new,src.read(item),ZIP_DEFLATED,compresslevel=2)
            add("启动知学伴.command",launch,True)
            add("可选-编译窗口读取.command",build,True)
            add("WechatWindow.swift",Path("native/WechatWindow.swift").read_bytes())
        base = app if mac else win
        for file in base.rglob("*"):
            if file.is_file():
                assert file.suffix.lower() not in [".db",".sqlite",".log",".node",".pem"], file
                add(("EduMate/" if mac else "")+file.relative_to(base).as_posix(),file.read_bytes())
    with ZipFile(target) as z:
        assert z.testzip() is None
        assert len(z.namelist()) == len(set(z.namelist()))
        if mac:
            binary = root+"Electron.app/Contents/MacOS/Electron"
            assert z.read(binary)[:8].hex()=="cffaedfe0c000001"
            for name in [binary,root+"启动知学伴.command",root+"可选-编译窗口读取.command"]:
                assert (z.getinfo(name).external_attr>>16)&0o111
            assert sum(stat.S_ISLNK(i.external_attr>>16) for i in z.infolist())>0
        print(target,len(z.namelist()),"OK",flush=True)

