using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

internal static class Boot
{
    public static readonly string Root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Artz Smart Pro");
    public static bool Test;
    public static int Result = 1;

    // Projek .artz yang diklik dua kali di Windows. Dihantar sekali kepada halaman, kemudian dikosongkan.
    public static string Project;

    public static byte[] Read(string id)
    {
        using Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(id);
        using MemoryStream copy = new MemoryStream();
        stream.CopyTo(copy);
        return copy.ToArray();
    }

    public static void Fail(string msg)
    {
        if (Test) Console.Error.WriteLine(msg);
        else MessageBox.Show(msg + "\n\nPastikan Microsoft Edge WebView2 Runtime tersedia.", "Artz Smart Pro", MessageBoxButtons.OK, MessageBoxIcon.Error);
    }

    [STAThread]
    private static int Main(string[] args)
    {
        Test = args.Length == 1 && args[0] == "--self-test";
        try
        {
            AppDomain.CurrentDomain.AssemblyResolve += (sender, e) =>
            {
                string name = new AssemblyName(e.Name).Name;
                return name == "Microsoft.Web.WebView2.Core" || name == "Microsoft.Web.WebView2.WinForms" ? Assembly.Load(Read(name)) : null;
            };
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            if (!Test)
            {
                if (args.Length == 1 && File.Exists(args[0])) Project = Path.GetFullPath(args[0]);
                FileType.Register();
            }
            string dir = Path.Combine(Root, "Runtime", "1.0.2903.40");
            Directory.CreateDirectory(dir);
            WriteIfChanged(Path.Combine(dir, "WebView2Loader.dll"), Read("Loader"));
            File.WriteAllBytes(Path.Combine(dir, "LICENSE.txt"), Read("License"));
            File.WriteAllBytes(Path.Combine(dir, "NOTICE.txt"), Read("Notices"));
            Launch(dir);
        }
        catch (Exception ex)
        {
            Fail(ex.ToString());
        }
        return Result;
    }

    // Tulis melalui fail sementara supaya fail asal tidak separuh siap. Pulangkan true jika berubah.
    public static bool WriteIfChanged(string path, byte[] data)
    {
        if (File.Exists(path) && File.ReadAllBytes(path).SequenceEqual(data)) return false;
        string temp = Path.Combine(Path.GetDirectoryName(path), Guid.NewGuid() + ".tmp");
        File.WriteAllBytes(temp, data);
        if (File.Exists(path)) File.Replace(temp, path, null);
        else File.Move(temp, path);
        return true;
    }

    // Berasingan supaya WebView2 hanya dimuat selepas AssemblyResolve sedia.
    [MethodImpl(MethodImplOptions.NoInlining)]
    private static void Launch(string dir)
    {
        CoreWebView2Environment.SetLoaderDllFolderPath(dir);
        Application.Run(new Studio());
    }
}
