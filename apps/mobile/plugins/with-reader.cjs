const { withAndroidManifest, withDangerousMod, withFinalizedMod, withXcodeProject } = require('@expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');
const { networkSecurityConfig } = require('../network-security.cjs');

module.exports = config => {
  config = withAndroidManifest(config, config => {
    config.modResults.manifest.application[0].$['android:networkSecurityConfig'] = '@xml/reader_network_security';
    return config;
  });

  config = withDangerousMod(config, ['android', async config => {
    const main = path.join(config.modRequest.platformProjectRoot, 'app/src/main');
    await fs.mkdir(path.join(main, 'res/xml'), { recursive: true });
    await fs.writeFile(path.join(main, 'res/xml/reader_network_security.xml'), networkSecurityConfig());
    const source = path.join(config.modRequest.projectRoot, '../desktop/reader');
    await fs.access(path.join(source, 'index.html'));
    await fs.rm(path.join(main, 'assets/reader'), { recursive: true, force: true });
    await fs.cp(source, path.join(main, 'assets/reader'), { recursive: true });
    return config;
  }]);

  // Expo generates both launcher XMLs during prebuild. Leave room for the
  // pencil and star inside the circular mask without shrinking themed icons.
  config = withFinalizedMod(config, ['android', async config => {
    const res = path.join(config.modRequest.platformProjectRoot, 'app/src/main/res');
    for (const name of ['ic_launcher', 'ic_launcher_round']) {
      const file = path.join(res, 'mipmap-anydpi-v26', name + '.xml');
      const xml = await fs.readFile(file, 'utf8');
      const foreground = '<foreground><inset android:inset="8%" android:drawable="@mipmap/ic_launcher_foreground"/></foreground>';
      const updated = xml.replace(/<foreground\s+android:drawable="@mipmap\/ic_launcher_foreground"\s*\/>/, foreground);
      if (!updated.includes(foreground)) throw Error('Unexpected adaptive icon format in ' + file);
      await fs.writeFile(file, updated);
    }
    return config;
  }]);

  config = withDangerousMod(config, ['ios', async config => {
    const appName = config.modRequest.projectName || 'NoteComplete';
    const dest = path.join(config.modRequest.platformProjectRoot, appName, 'reader');
    const source = path.join(config.modRequest.projectRoot, '../desktop/reader');
    await fs.access(path.join(source, 'index.html'));
    await fs.rm(dest, { recursive: true, force: true });
    await fs.cp(source, dest, { recursive: true });
    return config;
  }]);

  return withXcodeProject(config, config => {
    const project = config.modResults;
    const appName = config.modRequest.projectName || 'NoteComplete';
    const relPath = `${appName}/reader`;
    const groupKey = project.findPBXGroupKey({ name: appName }) || project.getFirstProject().firstProject.mainGroup;
    if (!project.hasFile(relPath)) {
      project.addResourceFile(relPath, { lastKnownFileType: 'folder' }, groupKey);
    }
    return config;
  });
};
