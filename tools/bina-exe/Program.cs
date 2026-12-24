using Mono.Cecil;

// Guna: bina-exe <fail.exe> <fail.html>
// Tukar halaman "App" di dalam EXE dengan HTML yang diberi. Bahagian lain EXE dikekalkan.
var (exe, html) = (args[0], args[1]);
var page = File.ReadAllBytes(html);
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
Console.WriteLine($"Siap: {exe} kini mengandungi {html} ({page.Length} bait)");

static AssemblyDefinition Read(string path) => AssemblyDefinition.ReadAssembly(path, new ReaderParameters { InMemory = true });
static Dictionary<string, byte[]> Data(AssemblyDefinition a) =>
    a.MainModule.Resources.OfType<EmbeddedResource>().ToDictionary(r => r.Name, r => r.GetResourceData());
