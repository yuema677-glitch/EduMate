using System.Windows.Forms;
using System.Drawing;
class Fixture {
  [System.STAThread] static void Main(){
    var w=new Form {Text="演示嘉宁妈妈",Width=750,Height=570};
    w.Controls.Add(new Label{Text="演示嘉宁妈妈",Left=30,Top=16,Width=480,Height=50,Font=new Font("Microsoft YaHei",21)});
    w.Controls.Add(new Label{Text="数学作业可以少做几题吗？",Left=48,Top=125,Width=600,Height=50,Font=new Font("Microsoft YaHei",18)});
    w.Controls.Add(new TextBox{Multiline=false,Left=20,Top=360,Width=650,Height=100});
    Application.Run(w);
  }
}

