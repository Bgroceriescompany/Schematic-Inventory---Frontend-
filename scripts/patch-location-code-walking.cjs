const fs = require('fs');
const path = require('path');

const filePath = path.resolve(__dirname, '../../Mapping-Backend/src/main/java/com/bgroceries/mapping/entity/LocationCode.java');
let content = fs.readFileSync(filePath, 'utf8');

if (!content.includes('private Integer walkingSequence;')) {
  const targetField = 'private String staffGuideName;';
  const newFields = `private String staffGuideName;

    @Column(name = "walking_sequence")
    private Integer walkingSequence = 0;`;

  content = content.replace(targetField, newFields);
}

if (!content.includes('public Integer getWalkingSequence()')) {
  const lastBraceIdx = content.lastIndexOf('}');
  const newMethods = `
    public Integer getWalkingSequence() { return walkingSequence != null ? walkingSequence : 0; }
    public void setWalkingSequence(Integer walkingSequence) { this.walkingSequence = walkingSequence; }
}
`;
  content = content.substring(0, lastBraceIdx) + newMethods;
}

fs.writeFileSync(filePath, content, 'utf8');
console.log('Successfully patched LocationCode.java with walkingSequence');
