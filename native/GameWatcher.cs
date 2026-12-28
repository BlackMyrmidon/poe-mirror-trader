using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

internal static class Program
{
    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowTextLength(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    private const int PollIntervalMs = 350;

    private static string WindowTitle(IntPtr hWnd)
    {
        int length = GetWindowTextLength(hWnd);
        if (length <= 0) return string.Empty;
        StringBuilder builder = new StringBuilder(length + 1);
        GetWindowText(hWnd, builder, builder.Capacity);
        return builder.ToString();
    }

    private static bool IsGameTitle(string title)
    {
        return title.IndexOf("Path of Exile", StringComparison.OrdinalIgnoreCase) >= 0
            && title.IndexOf("PoE Mirror Trader", StringComparison.OrdinalIgnoreCase) < 0;
    }

    private static string EscapeJson(string value)
    {
        if (string.IsNullOrEmpty(value)) return string.Empty;
        StringBuilder sb = new StringBuilder(value.Length + 8);
        foreach (char c in value)
        {
            switch (c)
            {
                case '\\': sb.Append("\\\\"); break;
                case '"': sb.Append("\\\""); break;
                case '\n': sb.Append("\\n"); break;
                case '\r': sb.Append("\\r"); break;
                case '\t': sb.Append("\\t"); break;
                default:
                    if (c < ' ')
                    {
                        sb.Append("\\u");
                        sb.Append(((int)c).ToString("x4"));
                    }
                    else
                    {
                        sb.Append(c);
                    }
                    break;
            }
        }
        return sb.ToString();
    }

    private static bool ParentAlive(int pid)
    {
        if (pid <= 0) return true;
        try
        {
            Process.GetProcessById(pid);
            return true;
        }
        catch (ArgumentException)
        {
            return false;
        }
        catch (InvalidOperationException)
        {
            return false;
        }
    }

    private static void Emit()
    {
        string foreground = WindowTitle(GetForegroundWindow());
        List<string> titles = new List<string>();
        EnumWindows(delegate(IntPtr hWnd, IntPtr lParam)
        {
            if (!IsWindowVisible(hWnd)) return true;
            string title = WindowTitle(hWnd);
            if (IsGameTitle(title))
            {
                titles.Add(title);
            }
            return true;
        }, IntPtr.Zero);

        StringBuilder json = new StringBuilder();
        json.Append("{\"fg\":\"");
        json.Append(EscapeJson(foreground));
        json.Append("\",\"titles\":[");
        for (int i = 0; i < titles.Count; i++)
        {
            if (i > 0) json.Append(',');
            json.Append('"');
            json.Append(EscapeJson(titles[i]));
            json.Append('"');
        }
        json.Append("]}");
        Console.WriteLine(json.ToString());
    }

    private static int Main(string[] args)
    {
        try
        {
            Console.OutputEncoding = new UTF8Encoding(false);
        }
        catch
        {
            // Keep the default encoding if stdout is not available.
        }
        int parentPid = 0;
        if (args.Length > 0) int.TryParse(args[0], out parentPid);
        while (ParentAlive(parentPid))
        {
            Emit();
            Console.Out.Flush();
            Thread.Sleep(PollIntervalMs);
        }
        return 0;
    }
}
