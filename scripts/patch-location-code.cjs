const fs = require('fs');
const path = require('path');

const filePath = path.resolve(__dirname, '../../Mapping-Backend/src/main/java/com/bgroceries/mapping/entity/LocationCode.java');
let content = fs.readFileSync(filePath, 'utf8');

// 1. Add fields after temperatureClass
if (!content.includes('private String canonicalCode;')) {
  const targetField = 'private String temperatureClass = "AMBIENT";';
  const newFields = `private String temperatureClass = "AMBIENT";

    @Column(name = "canonical_code", length = 150)
    private String canonicalCode;

    @Column(name = "fixture_id", length = 64)
    private String fixtureId;

    @Column(name = "face", length = 20)
    private String face = "A";

    @Column(name = "staff_guide_name", length = 255)
    private String staffGuideName;`;

  content = content.replace(targetField, newFields);
}

// 2. Add getters and setters before the last closing brace
if (!content.includes('public String getCanonicalCode()')) {
  const lastBraceIdx = content.lastIndexOf('}');
  const newMethods = `
    public String getCanonicalCode() { return canonicalCode; }
    public void setCanonicalCode(String canonicalCode) { this.canonicalCode = canonicalCode; }

    public String getFixtureId() { return fixtureId; }
    public void setFixtureId(String fixtureId) { this.fixtureId = fixtureId; }

    public String getFace() { return face; }
    public void setFace(String face) { this.face = face; }

    public String getStaffGuideName() { return staffGuideName; }
    public void setStaffGuideName(String staffGuideName) { this.staffGuideName = staffGuideName; }
}
`;
  content = content.substring(0, lastBraceIdx) + newMethods;
}

fs.writeFileSync(filePath, content, 'utf8');
console.log('Successfully patched LocationCode.java');
