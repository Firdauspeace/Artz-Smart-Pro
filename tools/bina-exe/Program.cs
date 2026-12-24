using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Mono.Cecil;

// Guna: bina-exe <fail.exe> <fail.html> <version.json>
// Tukar halaman "App" di dalam EXE dengan HTML yang diberi (bahagian lain EXE dikekalkan),
// kemudian tulis version.json yang dibaca oleh app di PC untuk mencari kemas kini.
var (exe, html, feed) = (args[0], args[1], args[2]);
var page = File.ReadAllBytes(html);
var hash = Convert.ToHexString(SHA256.HashData(page)).ToLowerInvariant();
var version = Regex.Match(Encoding.UTF8.GetString(page), "<meta name=\"artz-version\" content=\"(\\d+\\.\\d+\\.\\d+)\">").Groups[1].Value;
if (version == "") throw new Exception("Nombor versi (artz-version) tiada dalam " + html);
if (File.Exists(feed))
{
    var last = JsonDocument.Parse(File.ReadAllText(feed)).RootElement;
    if (last.GetProperty("sha256").GetString() != hash && Version.Parse(version) <= Version.Parse(last.GetProperty("version").GetString()!))
        throw new Exception($"HTML berubah tetapi versi masih {version}. Naikkan artz-version dalam {html}.");
}

var before = Read(exe);
var resources = before.MainModule.Resources;
var index = resources.ToList().FindIndex(r => r.Name == "App");
if (index < 0) throw new Exception("Halaman \"App\" tiada dalam " + exe);

var expected = Data(before);
expected["App"] = page;
resources[index] = new EmbeddedResource("App", resources[index].Attributes, page);

// Tulis ke fail sementara dan semak dahulu, supaya EXE asal tidak rosak jika gagal.
var temp = exe + ".tmp";
try
{
    before.Write(temp);
    var actual = Data(Read(temp));
    if (actual.Count != expected.Count || expected.Any(r => !actual.TryGetValue(r.Key, out var d) || !d.SequenceEqual(r.Value)))
        throw new Exception("Semakan gagal: kandungan EXE baharu tidak sepadan.");
    File.Move(temp, exe, true);
}
finally { File.Delete(temp); }
File.WriteAllText(feed, JsonSerializer.Serialize(new { version, sha256 = hash }) + "\n");
Console.WriteLine($"Siap: {exe} dan {feed} kini versi {version} ({page.Length} bait)");

static AssemblyDefinition Read(string path) => AssemblyDefinition.ReadAssembly(path, new ReaderParameters { InMemory = true });
static Dictionary<string, byte[]> Data(AssemblyDefinition a) =>
    a.MainModule.Resources.OfType<EmbeddedResource>().ToDictionary(r => r.Name, r => r.GetResourceData());
