using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Win32;

// Daftar fail .artz dengan Windows: ikon, nama jenis fail, dan app yang membukanya.
// Hanya untuk pengguna semasa (HKCU), jadi tidak perlu kebenaran pentadbir. Diulang setiap kali
// app dibuka supaya pautan dibetulkan jika EXE dipindahkan.
internal static class FileType
{
    private const string Classes = @"Software\Classes\", Id = "ArtzSmartPro.Project";

    [DllImport("shell32.dll")]
    private static extern void SHChangeNotify(int eventId, uint flags, IntPtr item1, IntPtr item2);

    public static void Register()
    {
        try
        {
            string icon = Path.Combine(Boot.Root, "artz-file.ico"), exe = Application.ExecutablePath;
            Directory.CreateDirectory(Boot.Root);
            bool changed = Boot.WriteIfChanged(icon, Boot.Read("FileIcon"));
            changed |= Set(Id, "", "Projek Artz Smart Pro");
            changed |= Set(Id + @"\DefaultIcon", "", icon);
            changed |= Set(Id + @"\shell\open\command", "", "\"" + exe + "\" \"%1\"");
            changed |= Set(@".artz\OpenWithProgids", Id, "");
            changed |= Set(".artz", "", Id);
            if (changed) SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero); // SHCNE_ASSOCCHANGED: segarkan ikon
        }
        catch (Exception)
        {
            // App masih boleh digunakan melalui "Buka projek" walaupun Windows menolak pendaftaran.
        }
    }

    private static bool Set(string key, string name, string value)
    {
        using RegistryKey k = Registry.CurrentUser.CreateSubKey(Classes + key);
        if (value.Equals(k.GetValue(name))) return false;
        k.SetValue(name, value);
        return true;
    }
}
