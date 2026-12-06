Pod::Spec.new do |s|
  s.name           = 'ReaderServer'
  s.version        = '1.0.0'
  s.summary        = 'Local loopback HTTP server for bundled NoteComplete reader + native UIPencilInteraction'
  s.description    = 'Serves bundled NoteComplete reader assets over 127.0.0.1 and bridges Apple Pencil Pro squeeze/double-tap events to JS.'
  s.author         = 'NoteComplete'
  s.homepage       = 'https://github.com/Emefedez/NoteComplete'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.{h,m,mm,swift}"
end
