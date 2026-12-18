import re

with open(r'c:\verde studios\verde labs erp\app\workspace\workspace.js', 'r', encoding='utf-8') as f:
    content = f.read()

replacement = '''      if(id) {
        var idx = list.findIndex(function(w) { return w.id === id; });
        if(idx > -1) {
          list[idx].name = name;
          list[idx].role = role;
          list[idx].canLogin = canLogin;
          list[idx].status = status;
          list[idx].userId = userId;
          if (password) {
            list[idx].password = password; // Only overwrite if provided, though required if canLogin
          } else if (canLogin === 'No') {
            list[idx].password = ''; // Clear if canLogin is No and empty
          }
          list[idx].notes = notes;
          list[idx].lastUpdated = new Date().toISOString();
          saveEmpWorkspaces(list);
          toast('Workspace updated successfully', 'success');
        }
        closeWorkspaceProvisioning();
      } else {
        var newWs = {
          id: 'WS-' + Math.floor(1000 + Math.random() * 9000),
          employeeId: employeeId,
          employeeName: emp ? emp.name : 'Unknown',
          department: dept,
          role: role,
          canLogin: canLogin,
          status: status,
          userId: userId,
          password: password,
          notes: notes,
          createdDate: new Date().toISOString(),
          lastUpdated: new Date().toISOString()
        };

        if (canLogin === 'Yes' && window.VERDE_FIREBASE_CONFIG && window.firebase) {
          toast('Provisioning secure Auth account...', 'info');
          
          var secondaryApp;
          try {
            secondaryApp = firebase.initializeApp(window.VERDE_FIREBASE_CONFIG, "Secondary");
          } catch(e) {
             secondaryApp = firebase.app("Secondary");
          }

          secondaryApp.auth().createUserWithEmailAndPassword(userId, password)
            .then(function() {
              secondaryApp.auth().signOut().then(function() {
                secondaryApp.delete();
              });
              
              list.push(newWs);
              saveEmpWorkspaces(list);
              toast('Workspace and Secure Login created successfully', 'success');
              closeWorkspaceProvisioning();
            })
            .catch(function(error) {
              secondaryApp.delete();
              toast('Firebase Error: ' + error.message, 'error');
            });
        } else {
          list.push(newWs);
          saveEmpWorkspaces(list);
          toast('Workspace created successfully', 'success');
          closeWorkspaceProvisioning();
        }
      }'''

pattern = r'      if\(id\) \{.*?toast\(\'Workspace created successfully\', \'success\'\);\n      \}\n      closeWorkspaceProvisioning\(\);\n'
content = re.sub(pattern, replacement + '\n', content, flags=re.DOTALL)

with open(r'c:\verde studios\verde labs erp\app\workspace\workspace.js', 'w', encoding='utf-8') as f:
    f.write(content)
