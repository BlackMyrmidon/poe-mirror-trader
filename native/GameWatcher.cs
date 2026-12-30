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

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    private static extern bool BringWindowToTop(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);

    [DllImport("user32.dll")]
    private static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);

    [DllImport("kernel32.dll")]
    private static extern uint GetCurrentThreadId();

    private const int PollIntervalMs = 350;
    private const int SwRestore = 9;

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

    private static bool IsGameWindow(IntPtr hWnd)
    {
        if (hWnd == IntPtr.Zero || !IsWindowVisible(hWnd)) return false;
        if (!IsGameTitle(WindowTitle(hWnd))) return false;
        uint pid;
        GetWindowThreadProcessId(hWnd, out pid);
        if (pid == 0) return false;
        try
        {
            Process process = Process.GetProcessById((int)pid);
            return process.ProcessName.StartsWith("PathOfExile", StringComparison.OrdinalIgnoreCase);
        }
        catch
        {
            return false;
        }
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

    private static IntPtr FindGameWindow()
    {
        IntPtr found = IntPtr.Zero;
        EnumWindows(delegate(IntPtr hWnd, IntPtr lParam)
        {
            if (!IsGameWindow(hWnd)) return true;
            found = hWnd;
            return false;
        }, IntPtr.Zero);
        return found;
    }

    private static int FocusGameWindow()
    {
        IntPtr hWnd = FindGameWindow();
        if (hWnd == IntPtr.Zero) return 1;
        if (GetForegroundWindow() == hWnd) return 0;
        IntPtr foreground = GetForegroundWindow();
        uint foregroundThread = 0;
        if (foreground != IntPtr.Zero)
        {
            uint foregroundPid;
            foregroundThread = GetWindowThreadProcessId(foreground, out foregroundPid);
        }
        uint currentThread = GetCurrentThreadId();
        bool attached = false;
        if (foregroundThread != 0 && foregroundThread != currentThread)
        {
            attached = AttachThreadInput(currentThread, foregroundThread, true);
        }
        try
        {
            ShowWindowAsync(hWnd, SwRestore);
            BringWindowToTop(hWnd);
            SetForegroundWindow(hWnd);
            Thread.Sleep(150);
        }
        finally
        {
            if (attached) AttachThreadInput(currentThread, foregroundThread, false);
        }
        return GetForegroundWindow() == hWnd ? 0 : 1;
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
        IntPtr fgWindow = GetForegroundWindow();
        string foreground = IsGameWindow(fgWindow) ? WindowTitle(fgWindow) : string.Empty;
        List<string> titles = new List<string>();
        EnumWindows(delegate(IntPtr hWnd, IntPtr lParam)
        {
            if (IsGameWindow(hWnd))
            {
                titles.Add(WindowTitle(hWnd));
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
        if (args.Length > 0 && string.Equals(args[0], "--focus", StringComparison.OrdinalIgnoreCase))
        {
            return FocusGameWindow();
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
