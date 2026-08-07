import * as vscode from "vscode";

export function activate(context: vscode.ExtensionContext) {
  const disposable = vscode.commands.registerCommand("flow.openPreview", () => {
    vscode.window.showInformationMessage("Flow preview is not implemented yet.");
  });
  context.subscriptions.push(disposable);
}

export function deactivate() {}
