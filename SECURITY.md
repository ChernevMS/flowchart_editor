# Security

Report suspected security issues privately to the repository owner using GitHub private vulnerability reporting when available, or a private contact channel already established with the maintainer. Include the app version, platform and a minimal synthetic project or description. Keep personal diagrams and credentials out of reports.

The desktop hosts are intended to display only the bundled offline editor. Changes to navigation, file dialogs, printing, capabilities or the native bridge require review. Before releasing, run npm audit and RustSec cargo audit against the committed lockfiles. Record unresolved advisories and their impact in the release report.
