using System;
using System.Text;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Windows.Automation;
using System.IO;
using System.Collections.Generic;

// No global input injection or desktop framebuffer access.
class WechatWindow {
    delegate bool Callback(IntPtr h, IntPtr unused);
    [StructLayout(LayoutKind.Sequential)] struct Rect { public int X,Y,W,H; }
    [DllImport("user32")] static extern bool EnumWindows(Callback cb, IntPtr data);
    [DllImport("user32")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32")] static extern bool SetProcessDPIAware();
    [DllImport("user32")] static extern IntPtr GetWindowDpiAwarenessContext(IntPtr h);
    [DllImport("user32")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr ctx);
    [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h, out int pid);
    [DllImport("user32",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h,StringBuilder s,int n);
    [DllImport("user32")] static extern bool GetClientRect(IntPtr h,out Rect r);
    [DllImport("user32")] static extern bool PrintWindow(IntPtr h,IntPtr dc,uint flags);
    static readonly HashSet<int> owners = new HashSet<int>();
    static string Identity(IntPtr h) {
        int pid; Rect r;
        GetWindowThreadProcessId(h,out pid);
        if(!owners.Contains(pid)||!IsWindowVisible(h)||IsIconic(h)||!GetClientRect(h,out r)||r.W<260||r.H<180)return null;
        var title=new StringBuilder(512);
        if(GetWindowText(h,title,512)<=0)return null;
        return h.ToInt64()+"\t"+pid+"\t"+Convert.ToBase64String(Encoding.UTF8.GetBytes(title.ToString()));
    }
    static bool Fill(IntPtr h,string key,string draft) {
        var w=AutomationElement.FromHandle(h);
        var bounds=w.Current.BoundingRectangle;
        var fields=w.FindAll(TreeScope.Descendants,new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Edit));
        ValuePattern target=null;
        foreach(AutomationElement e in fields){
            var rect=e.Current.BoundingRectangle;
            if(e.Current.IsPassword||!e.Current.IsEnabled||e.Current.IsOffscreen||
               rect.Top<bounds.Top+bounds.Height*0.52||rect.Width<bounds.Width*0.4||
               e.Current.ProcessId!=w.Current.ProcessId)continue;
            object pattern;
            if(!e.TryGetCurrentPattern(ValuePattern.Pattern,out pattern))continue;
            var value=(ValuePattern)pattern;
            if(value.Current.IsReadOnly)continue;
            if(target!=null||!String.IsNullOrEmpty(value.Current.Value))return false;
            target=value;
        }
        if(target==null||key!=Identity(h)||!String.IsNullOrEmpty(target.Current.Value))return false;
        target.SetValue(draft);
        return target.Current.Value.Replace("\r\n","\n")==draft.Replace("\r\n","\n");
    }
    [MTAThread] static int Main(string[] args) {
        try {
            SetProcessDPIAware();
            Console.OutputEncoding=new UTF8Encoding(false);
            Console.InputEncoding=new UTF8Encoding(false);
#if FIXTURE
            string[] names={"EduMateFixture"};
#else
            string[] names=args[0].StartsWith("work-")?new string[]{"WXWork"}:new string[]{"WeChat","Weixin"};
#endif
            if(args[0].StartsWith("work-")){args[0]=args[0].Substring(5);if(args[0]=="fill")return 4;}
            foreach(string name in names)foreach(var p in Process.GetProcessesByName(name))owners.Add(p.Id);
            if(args[0]=="list"){
                EnumWindows(delegate(IntPtr h,IntPtr unused){var key=Identity(h);if(key!=null)Console.WriteLine(key);return true;},IntPtr.Zero);
                return 0;
            }
            string token=Console.ReadLine();
            var handle=new IntPtr(long.Parse(token.Split('\t')[0]));
            if(Identity(handle)!=token)return 2;
            if(args[0]=="fill"){
                string draft=Console.In.ReadToEnd();
                if(draft.Length==0||draft.Length>3000)return 3;
                return Fill(handle,token,draft)?0:3;
            }
            if(args[0]!="capture")return 4;
            // PrintWindow paints in the target's logical coordinate space. This
            // helper exits after one capture so this thread isn't reused.
            try{ SetThreadDpiAwarenessContext(GetWindowDpiAwarenessContext(handle)); }
            catch(EntryPointNotFoundException){}
            Rect r;
            if(!GetClientRect(handle,out r)||(long)r.W*r.H>18000000)return 5;
            using(var img=new Bitmap(r.W,r.H,PixelFormat.Format24bppRgb)){
                using(var g=Graphics.FromImage(img)){
                    var dc=g.GetHdc();
                    try{if(!PrintWindow(handle,dc,3))return 6;}finally{g.ReleaseHdc(dc);}
                }
                if(Identity(handle)!=token)return 7;
                using(var buffer=new MemoryStream()){
                    img.Save(buffer,ImageFormat.Png);
                    buffer.WriteTo(Console.OpenStandardOutput());
                }
            }
            return 0;
        } catch {return 9;}
    }
}
