using System;
using System.Drawing;
using System.IO;
using System.Text;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal class Studio : Form
{
    private const string Url = "https://artzsmart.invalid/index.html";
    private const string OpenUrl = "https://artzsmart.invalid/open";

    private readonly WebView2 view = new WebView2();
    private readonly Timer timeout = new Timer { Interval = 90000 };
    private bool closing, checking;

    public Studio()
    {
        Text = "Artz Smart Pro";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(1240, 820);
        MinimumSize = new Size(900, 650);
        if (Boot.Test)
        {
            Opacity = 0;
            ShowInTaskbar = false;
        }
        else WindowState = FormWindowState.Maximized;
        view.Dock = DockStyle.Fill;
        Controls.Add(view);
        Shown += Init;
        FormClosing += Confirm;
    }

    private async void Confirm(object sender, FormClosingEventArgs e)
    {
        if (closing || Boot.Test || view.CoreWebView2 == null) return;
        e.Cancel = true;
        if (checking) return;
        checking = true;
        try { await view.CoreWebView2.ExecuteScriptAsync("askClose()"); }
        catch (Exception ex) { MessageBox.Show(this, ex.Message); }
        finally { checking = false; }
    }

    private void Stop(string s)
    {
        Boot.Fail(s);
        closing = true;
        Close();
    }

    private async void Init(object sender, EventArgs e)
    {
        try
        {
            if (Boot.Test)
            {
                timeout.Tick += (o, a) => Stop("Timeout");
                timeout.Start();
            }
            CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Boot.Root, Boot.Test ? "TestProfile" : "Profile"), null);
            await view.EnsureCoreWebView2Async(env);
            CoreWebView2 core = view.CoreWebView2;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.AddWebResourceRequestedFilter(Url, CoreWebView2WebResourceContext.Document);
            core.AddWebResourceRequestedFilter(OpenUrl, CoreWebView2WebResourceContext.All);
            core.WebResourceRequested += (o, a) =>
            {
                if (a.Request.Uri == Url)
                    a.Response = env.CreateWebResourceResponse(new MemoryStream(Boot.Read("App")), 200, "OK", "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store");
                else if (a.Request.Uri == OpenUrl)
                    a.Response = OpenProject(env);
            };
            core.NavigationStarting += (o, a) => { if (a.Uri != Url) a.Cancel = true; };
            core.NewWindowRequested += (o, a) => a.Handled = true;
            core.WebMessageReceived += (o, a) =>
            {
                if (!Boot.Test && a.Source == Url && a.TryGetWebMessageAsString() == "close23")
                {
                    closing = true;
                    BeginInvoke(new Action(Close));
                }
            };
            core.WindowCloseRequested += (o, a) => Close();
            core.ProcessFailed += (o, a) => { if (a.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) Stop("Editor stopped unexpectedly."); };
            core.ContainsFullScreenElementChanged += (o, a) =>
            {
                FormBorderStyle = core.ContainsFullScreenElement ? FormBorderStyle.None : FormBorderStyle.Sizable;
                WindowState = FormWindowState.Maximized;
            };
            core.DownloadStarting += (o, a) => a.Handled = false;
            if (Boot.Test)
            {
                core.WebMessageReceived += (o, a) =>
                {
                    string text = a.TryGetWebMessageAsString();
                    if (text == "PASS")
                    {
                        Boot.Result = 0;
                        closing = true;
                        Close();
                    }
                    else Stop(text);
                };
            }
            core.NavigationCompleted += async (o, a) =>
            {
                try
                {
                    if (!a.IsSuccess) Stop(a.WebErrorStatus.ToString());
                    else if (Boot.Test) await core.ExecuteScriptAsync(Encoding.UTF8.GetString(Boot.Read("Test")).TrimStart('\ufeff'));
                    else
                    {
                        Boot.Result = 0;
                        view.Focus();
                    }
                }
                catch (Exception ex) { Stop(ex.ToString()); }
            };
            core.Navigate(Url);
        }
        catch (Exception ex) { Stop(ex.ToString()); }
    }

    // Halaman bertanya sekali semasa bermula: 200 dengan isi fail, 204 jika tiada fail, 500 jika gagal dibaca.
    private static CoreWebView2WebResourceResponse OpenProject(CoreWebView2Environment env)
    {
        string path = Boot.Project;
        Boot.Project = null;
        if (path == null) return env.CreateWebResourceResponse(null, 204, "No Content", "Cache-Control: no-store");
        string name = "X-Name: " + Uri.EscapeDataString(Path.GetFileName(path)) + "\r\nCache-Control: no-store";
        try { return env.CreateWebResourceResponse(File.OpenRead(path), 200, "OK", "Content-Type: application/octet-stream\r\n" + name); }
        catch (Exception) { return env.CreateWebResourceResponse(null, 500, "Error", name); }
    }
}
