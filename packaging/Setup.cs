using System;
using System.IO;
using System.IO.Compression;
using System.Windows.Forms;
using System.Diagnostics;
using System.Reflection;

class OfficeSetup {
 [STAThread]
 static int Main(string[] args) {
  bool verify=args.Length==2 && args[0]=="--extract";
  try {
   var programs=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","Slave Your Agents");
   var target=verify?Path.GetFullPath(args[1]):Path.Combine(programs,"app-RELEASE_ID");
   if(verify&&Directory.Exists(target))throw new IOException("Choose a new directory");
   if(!Directory.Exists(target)){
    var staging=target+"-"+Guid.NewGuid().ToString("N");
    Directory.CreateDirectory(staging);
    using(var data=Assembly.GetExecutingAssembly().GetManifestResourceStream("payload"))
    using(var zip=new ZipArchive(data,ZipArchiveMode.Read)){
     foreach(var file in zip.Entries){
      string path=Path.GetFullPath(Path.Combine(staging,file.FullName));
      if(!path.StartsWith(staging+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))
       throw new IOException("Invalid entry");
      Directory.CreateDirectory(Path.GetDirectoryName(path));
      file.ExtractToFile(path);
     }
    }
    Directory.Move(staging,target);
   }
   if(verify)return 0;
   var node=Path.Combine(target,"node.exe");
   var script="\""+Path.Combine(target,"desktop.mjs")+"\"";
   dynamic wsh=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
   var menu=Environment.GetFolderPath(Environment.SpecialFolder.Programs);
   dynamic shortcut=wsh.CreateShortcut(Path.Combine(menu,"Slave Your Agents.lnk"));
   shortcut.TargetPath=node;
   shortcut.Arguments=script;
   shortcut.WorkingDirectory=target;
   shortcut.Save();
   Process.Start(new ProcessStartInfo(node,script){WorkingDirectory=target,UseShellExecute=true});
   return 0;
  }catch(Exception e){
   if(!verify)MessageBox.Show(e.Message,"Slave Your Agents",MessageBoxButtons.OK,MessageBoxIcon.Error);
   return 1;
  }
 }
}
