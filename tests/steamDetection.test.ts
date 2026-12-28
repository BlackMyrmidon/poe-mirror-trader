import { describe, expect, it } from 'vitest';
import { parseSteamLibraryFolders } from '../electron/clientLog';

describe('parseSteamLibraryFolders', () => {
  const vdf = `"libraryfolders"
{
	"0"
	{
		"path"		"C:\\\\Program Files (x86)\\\\Steam"
		"label"		""
		"contentid"		"1234567890"
	}
	"1"
	{
		"path"		"D:\\\\SteamLibrary"
		"apps"
		{
			"238960"		"123456"
		}
	}
	"2"
	{
		"path"		"E:\\\\SteamLibrary"
	}
	"3"
	{
		"path"		"D:\\\\SteamLibrary"
	}
}`;

  it('returns every library path from libraryfolders.vdf, including custom drives', () => {
    expect(parseSteamLibraryFolders(vdf)).toEqual([
      'C:\\Program Files (x86)\\Steam',
      'D:\\SteamLibrary',
      'E:\\SteamLibrary',
    ]);
  });

  it('handles forward slashes and empty input', () => {
    expect(parseSteamLibraryFolders('"path" "F:/Games/Steam"')).toEqual(['F:/Games/Steam']);
    expect(parseSteamLibraryFolders('')).toEqual([]);
    expect(parseSteamLibraryFolders('"libraryfolders" { }')).toEqual([]);
  });
});
