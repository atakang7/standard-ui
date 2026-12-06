param(
  [string]$Title = "Choose a project folder",
  [string]$InitialDirectory = "",
  [switch]$CheckOnly,
  [string]$OutFile = "",
  [string]$ParamsFile = ""
)

if ($ParamsFile -and (Test-Path $ParamsFile)) {
    try {
      $params = Get-Content -Raw -Path $ParamsFile | ConvertFrom-Json
      if ($params.title) { $Title = $params.title }
      if ($params.initial) { $InitialDirectory = $params.initial }
      if ($params.outFile) { $OutFile = $params.outFile }
    } catch { }
  }

$ErrorActionPreference = "Stop"

$code = @'
using System;
using System.Runtime.InteropServices;

public static class ModernFolderPicker
{
    private const uint FOS_PICKFOLDERS = 0x00000020;
    private const uint FOS_FORCEFILESYSTEM = 0x00000040;
    private const uint FOS_PATHMUSTEXIST = 0x00000800;
    private const uint SIGDN_FILESYSPATH = 0x80058000;

    [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = true)]
    private static extern int SHCreateItemFromParsingName(
        [MarshalAs(UnmanagedType.LPWStr)] string pszPath,
        IntPtr pbc,
        [MarshalAs(UnmanagedType.LPStruct)] Guid riid,
        out IShellItem ppv);

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [ComImport]
    [Guid("DC1C5A9C-E88A-4DDE-A5A1-60F82A20AEF7")]
    private class FileOpenDialogCom { }

    [ComImport]
    [Guid("42F85136-DB7E-439C-85F1-E4075D135FC8")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IFileDialog
    {
        [PreserveSig] int Show(IntPtr parent);
        void SetFileTypes(uint cFileTypes, IntPtr rgFilterSpec);
        void SetFileTypeIndex(uint iFileType);
        void GetFileTypeIndex(out uint piFileType);
        void Advise(IntPtr pfde, out uint pdwCookie);
        void Unadvise(uint dwCookie);
        void SetOptions(uint fos);
        void GetOptions(out uint pfos);
        void SetDefaultFolder(IShellItem psi);
        void SetFolder(IShellItem psi);
        void GetFolder(out IShellItem ppsi);
        void GetCurrentSelection(out IShellItem ppsi);
        void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string pszName);
        void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string pszName);
        void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string pszTitle);
        void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string pszText);
        void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string pszLabel);
        void GetResult(out IShellItem ppsi);
        void AddPlace(IShellItem psi, int alignment);
        void SetDefaultExtension([MarshalAs(UnmanagedType.LPWStr)] string pszDefaultExtension);
        void Close(int hr);
        void SetClientGuid(ref Guid guid);
        void ClearClientData();
        void SetFilter(IntPtr pFilter);
    }

    [ComImport]
    [Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IShellItem
    {
        void BindToHandler(IntPtr pbc, ref Guid bhid, ref Guid riid, out IntPtr ppv);
        void GetParent(out IShellItem ppsi);
        void GetDisplayName(uint sigdnName, out IntPtr ppszName);
        void GetAttributes(uint sfgaoMask, out uint psfgaoAttribs);
        void Compare(IShellItem psi, uint hint, out int piOrder);
    }

    public static string Pick(string title, string initialDirectory)
    {
        IFileDialog dialog = (IFileDialog)new FileOpenDialogCom();
        try
        {
            uint options;
            dialog.GetOptions(out options);
            dialog.SetOptions(options | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_PATHMUSTEXIST);

            if (!string.IsNullOrWhiteSpace(title))
            {
                dialog.SetTitle(title);
            }

            if (!string.IsNullOrWhiteSpace(initialDirectory))
            {
                IShellItem initialItem;
                Guid shellItemGuid = typeof(IShellItem).GUID;
                if (SHCreateItemFromParsingName(initialDirectory, IntPtr.Zero, shellItemGuid, out initialItem) == 0 && initialItem != null)
                {
                    dialog.SetFolder(initialItem);
                    Marshal.ReleaseComObject(initialItem);
                }
            }

            IntPtr owner = GetForegroundWindow();
            int hr = dialog.Show(owner);
            if (hr != 0)
            {
                return null;
            }

            IShellItem resultItem;
            dialog.GetResult(out resultItem);
            if (resultItem == null)
            {
                return null;
            }

            IntPtr ptr = IntPtr.Zero;
            try
            {
                resultItem.GetDisplayName(SIGDN_FILESYSPATH, out ptr);
                return ptr != IntPtr.Zero ? Marshal.PtrToStringUni(ptr) : null;
            }
            finally
            {
                if (ptr != IntPtr.Zero) Marshal.FreeCoTaskMem(ptr);
                Marshal.ReleaseComObject(resultItem);
            }
        }
        finally
        {
            Marshal.ReleaseComObject(dialog);
        }
    }
}
'@

Add-Type -TypeDefinition $code -Language CSharp

if ($CheckOnly) {
  Write-Output "OK"
  exit 0
}

$selected = [ModernFolderPicker]::Pick($Title, $InitialDirectory)
if ($selected) {
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  Write-Output $selected
  if ($OutFile) {
    Set-Content -Path $OutFile -Value $selected -Encoding UTF8
  }
} elseif ($OutFile) {
  Set-Content -Path $OutFile -Value "CANCELLED" -Encoding UTF8
}
